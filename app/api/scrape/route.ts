import { NextRequest, NextResponse } from "next/server";
import path from "path";
import fs from "fs-extra";
import { jobState, resetJob, addLog, broadcast } from "@/lib/store";
import { scraperRegistry, createScraper } from "@/lib/scrapers";
import { Downloader } from "@/lib/Downloader";
import { sleep } from "@/lib/utils";
import type { ImageRecord } from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Scrapers that work well in face mode (API + direct HTML scraping)
const FACE_MODE_SOURCES = new Set([
  "wikimedia",
  "openverse",
  "pexels",
  "pixabay",
  "unsplash",
  "bing",
  "duckduckgo",
  "google",
]);

// News scrapers that use cheerio HTML parsing (skip in face mode)
const NEWS_SCRAPERS = new Set([
  "prothomalo",
  "dailystar",
  "bdnews24",
  "banglatribune",
  "jugantor",
]);

// ── POST /api/scrape — start a scrape job ─────────────────────────────────────
export async function POST(req: NextRequest) {
  if (jobState.running) {
    return NextResponse.json({ error: "Job already running" }, { status: 409 });
  }

  const body = (await req.json()) as {
    sources: string[];
    category: string;
    limit: number | string;
    outputDir: string;
    faceMode: boolean;
  };

  const { sources, category, outputDir = "./output", faceMode = false } = body;
  const limit = Math.max(1, parseInt(String(body.limit), 10) || 30);

  if (!sources?.length) {
    return NextResponse.json({ error: "sources required" }, { status: 400 });
  }

  resetJob(sources, limit);
  const jobId = jobState.jobId!;

  // Return immediately — scrape runs in background
  const res = NextResponse.json({ jobId });

  // ── Background scrape (fire and forget) ───────────────────────────────────
  void runScrape({ sources, category, limit, outputDir, faceMode, jobId });

  return res;
}

async function runScrape(opts: {
  sources: string[];
  category: string;
  limit: number;
  outputDir: string;
  faceMode: boolean;
  jobId: string;
}) {
  const { sources, category, limit, outputDir, faceMode } = opts;
  const startTime = Date.now();

  const absOutput = path.resolve(outputDir);
  await fs.ensureDir(absOutput);

  await sleep(80); // let HTTP response flush first
  broadcast({ type: "start", jobId: opts.jobId, sources, category, limit });
  addLog(
    "info",
    `Scraping: [${sources.join(", ")}] | ${category} | limit ${limit}`,
  );

  const allImages: ImageRecord[] = [];

  // ── Phase 1: Collect URLs from all sources ────────────────────────────────
  for (let i = 0; i < sources.length; i++) {
    if (jobState.cancelled) break;

    const key = sources[i]!;

    // Skip news scrapers in face mode — they use HTML parsing and
    // return 0 results for face-specific category queries
    if (faceMode && NEWS_SCRAPERS.has(key)) {
      jobState.sourceDone[key] = { count: 0, error: 'skipped (face mode uses API sources only)' };
      broadcast({ type: 'source:skip', source: key });
      addLog('warn', `${key}: skipped (face mode — use Wikimedia/Openverse/Pixabay instead)`);
      continue;
    }

    jobState.currentSource = key;
    broadcast({
      type: "source:start",
      source: key,
      index: i,
      total: sources.length,
    });
    addLog("info", `[${i + 1}/${sources.length}] Scraping ${key}...`);

    const srcStart = Date.now();

    try {
      const scraper = createScraper(key);
      const imgs = await scraper.getImageUrls({ category, limit });

      // Trust each scraper's own category query — no post-filter needed
      allImages.push(...imgs);
      jobState.sourceDone[key] = { count: imgs.length };

      const elapsed = ((Date.now() - srcStart) / 1000).toFixed(1);
      broadcast({ type: "source:done", source: key, count: imgs.length });
      addLog("success", `${key}: ${imgs.length} images (${elapsed}s)`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message.split("\n")[0]! : String(err);
      jobState.sourceDone[key] = { count: 0, error: msg };
      broadcast({ type: "source:error", source: key, error: msg });
      addLog("error", `${key}: ${msg}`);
    }

    if (i < sources.length - 1 && !jobState.cancelled) await sleep(800);
  }

  if (jobState.cancelled) {
    jobState.running = false;
    jobState.phase = "idle";
    broadcast({ type: "cancelled" });
    addLog("warn", "Scrape cancelled");
    return;
  }

  // ── Phase 2: Download images ───────────────────────────────────────────────
  jobState.phase = "downloading";
  broadcast({
    type: "phase:change",
    phase: "downloading",
    total: allImages.length,
  });
  addLog("info", `Downloading ${allImages.length} images...`);

  const downloader = new Downloader({ outputDir: absOutput });

  for (const img of allImages) {
    if (jobState.cancelled) break;

    const result = await downloader.download(img);
    jobState.stats = downloader.stats;
    broadcast({ type: "stats", stats: jobState.stats });

    if (result.status === "downloaded") {
      const webPath =
        "/output/" +
        path.relative(absOutput, result.filepath).replace(/\\/g, "/");
      const enriched = { ...img, localPath: webPath };
      jobState.images.push(enriched);
      broadcast({ type: "image", image: enriched });
    }
  }

  // ── Complete ───────────────────────────────────────────────────────────────
  jobState.running = false;
  jobState.phase = "done";
  jobState.duration = Date.now() - startTime;
  jobState.completedAt = new Date().toISOString();
  jobState.currentSource = null;

  broadcast({
    type: "complete",
    stats: jobState.stats,
    duration: jobState.duration,
  });
  addLog(
    "success",
    `Done! ↓${jobState.stats.downloaded} ✗${jobState.stats.failed} ⊘${jobState.stats.skipped}`,
  );
}

// ── DELETE /api/scrape — cancel ───────────────────────────────────────────────
export async function DELETE() {
  jobState.cancelled = true;
  jobState.running = false;
  jobState.phase = "idle";
  broadcast({ type: "cancelled" });
  return NextResponse.json({ cancelled: true });
}
