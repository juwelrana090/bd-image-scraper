import 'dotenv/config';
import express, { Request, Response } from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs-extra';
import { scraperRegistry, createScraper } from './index';
import { Downloader } from './Downloader';
import { sleep, isFaceRelated } from './utils';
import type { ImageRecord, DownloadStats } from './types';

// ─── Types ─────────────────────────────────────────────────────────────────────

interface LogEntry {
  level: 'info' | 'success' | 'error' | 'warn';
  message: string;
  timestamp: string;
}

interface ScrapeJob {
  running: boolean;
  cancelled: boolean;
  jobId: string | null;
  stats: DownloadStats;
  currentSource: string | null;
  log: LogEntry[];
  images: (ImageRecord & { localPath: string })[];
  startedAt: string | null;
  completedAt: string | null;
  duration: number | null;
}

type SseClient = Response;

// ─── State ────────────────────────────────────────────────────────────────────

let job: ScrapeJob = {
  running: false,
  cancelled: false,
  jobId: null,
  stats: { downloaded: 0, failed: 0, skipped: 0, total: 0 },
  currentSource: null,
  log: [],
  images: [],
  startedAt: null,
  completedAt: null,
  duration: null,
};

const clients = new Set<SseClient>();

// ─── SSE Helpers ───────────────────────────────────────────────────────────────

function broadcast(event: Record<string, unknown>) {
  const eventType = (event['type'] as string) || 'message';
  const payload   = `event: ${eventType}\ndata: ${JSON.stringify(event)}\n\n`;
  clients.forEach(c => {
    try {
      c.write(payload);
      // Force flush to bypass Node.js socket write buffering
      const socket = (c as any).socket || (c as any).req?.socket;
      if (socket?.writable) socket.uncork?.();
    } catch {
      clients.delete(c);
    }
  });
}

function addLog(level: LogEntry['level'], message: string) {
  const entry: LogEntry = { level, message, timestamp: new Date().toISOString() };
  job.log.push(entry);
  if (job.log.length > 200) job.log.shift(); // keep last 200
  broadcast({ type: 'log', ...entry });
}

// ─── Source Config Helper ───────────────────────────────────────────────────────

const SOURCE_ENV_KEYS: Record<string, string> = {
  google: 'SERPAPI_KEY',
  pexels: 'PEXELS_API_KEY',
  unsplash: 'UNSPLASH_ACCESS_KEY',
  pixabay: 'PIXABAY_API_KEY',
};

// ─── Express App Setup ─────────────────────────────────────────────────────────

const app = express();
app.use(cors());
app.use(express.json());

// ─── Routes ─────────────────────────────────────────────────────────────────────

// Serve UI
app.get('/', (req: Request, res: Response) => {
  res.sendFile(path.join(__dirname, '..', 'ui', 'index.html'));
});

// Serve output directory
const outputDir = process.env.OUTPUT_DIR || './output';
app.use('/output', express.static(outputDir));

// Get all sources with configuration status
app.get('/api/sources', (req: Request, res: Response) => {
  // Mark google as permanently disabled regardless of key presence
  const sources = Object.entries(scraperRegistry).map(([key, ScraperConstructor]) => {
    const scraper = new ScraperConstructor();
    const envKey = SOURCE_ENV_KEYS[key] ?? null;
    const requiresKey = envKey !== null;
    const keyConfigured = requiresKey ? !!process.env[envKey] : true;
    const disabled = key === "google"; // always throws, hide from auto-select

    return {
      key,
      name: scraper.name,
      categories: Object.keys(scraper.categories),
      requiresKey,
      keyConfigured: disabled ? false : keyConfigured,
      envKey,
      disabled,
    };
  });

  res.json(sources);
});

// Get current job status
app.get('/api/status', (req: Request, res: Response) => {
  res.json(job);
});

// Compact live status for polling (smaller payload)
app.get("/api/status/live", (_req: Request, res: Response) => {
  res.json({
    running: job.running,
    cancelled: job.cancelled,
    currentSource: job.currentSource,
    stats: job.stats,
    scrapePhase: job.running
      ? job.stats.total > 0
        ? "downloading"
        : "scraping"
      : job.completedAt
        ? "done"
        : "idle",
    log: job.log.slice(-5), // last 5 log entries only
    imageCount: job.images.length,
    duration: job.duration,
  });
});

// Start a new scrape job
app.post('/api/scrape', (req: Request, res: Response) => {
  const { sources, category, limit, outputDir: customOutputDir, faceMode } = req.body;

  // Validation
  if (job.running) {
    res.status(409).json({ error: 'A scrape job is already running' });
    return;
  }

  if (!sources || !Array.isArray(sources) || sources.length === 0) {
    res.status(400).json({ error: 'Sources array is required' });
    return;
  }

  if (!category || typeof category !== 'string') {
    res.status(400).json({ error: 'Category is required' });
    return;
  }

  // Accept both number and string (Alpine input returns string)
  const parsedLimit = typeof limit === "number" ? limit : parseInt(limit as string, 10);
  if (!parsedLimit || isNaN(parsedLimit) || parsedLimit <= 0) {
    res.status(400).json({ error: "Limit must be a positive number" });
    return;
  }

  // Reset job state
  job = {
    running: true,
    cancelled: false,
    jobId: Date.now().toString(),
    stats: { downloaded: 0, failed: 0, skipped: 0, total: 0 },
    currentSource: null,
    log: [],
    images: [],
    startedAt: new Date().toISOString(),
    completedAt: null,
    duration: null,
  };

  res.json({ jobId: job.jobId });

  // Run scrape in background
  (async () => {
    const finalOutputDir = customOutputDir || process.env.OUTPUT_DIR || './output';
    await fs.ensureDir(finalOutputDir);
    const startTime = Date.now();

    // Small delay so browser SSE connection processes any pending data first
    await sleep(100);

    broadcast({
      type: 'start',
      jobId: job.jobId,
      sources,
    });
    addLog('info', `Starting scrape: ${sources.join(', ')} | category: ${category} | limit: ${parsedLimit}`);

    const allImages: ImageRecord[] = [];

    for (const key of sources) {
      if (job.cancelled) break;

      job.currentSource = key;
      broadcast({ type: 'source:start', source: key });
      addLog('info', `Scraping ${key}...`);

      try {
        const scraper = createScraper(key);

        // Progress tracking during URL collection
        let scrapeProgress = 0;
        const progressInterval = setInterval(() => {
          if (scrapeProgress > 0) {
            broadcast({
              type: "source:progress",
              source: key,
              collected: scrapeProgress,
              limit: parsedLimit,
            });
          }
        }, 3_000);

        try {
          const imgs = await scraper.getImageUrls({ category, limit: parsedLimit });
          scrapeProgress = imgs.length;
          clearInterval(progressInterval);

          // Apply face filtering if faceMode is enabled
          const filteredImgs = faceMode
            ? imgs.filter((img) => isFaceRelated(img.title + " " + img.alt))
            : imgs;
          allImages.push(...filteredImgs);

          if (faceMode) {
            addLog(
              "info",
              `${key}: ${imgs.length} found → ${filteredImgs.length} face-related after filter`,
            );
          }

          broadcast({ type: 'source:done', source: key, count: filteredImgs.length });
          addLog('success', `${key}: found ${filteredImgs.length} images`);
        } catch (err) {
          clearInterval(progressInterval);
          throw err; // Re-throw to be caught by outer catch
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        broadcast({ type: 'source:error', source: key, error: msg });
        addLog('error', `${key}: ${msg}`);
      }

      if (!job.cancelled) await sleep(1500);
    }

    if (!job.cancelled) {
      addLog('info', `Downloading ${allImages.length} images...`);
      broadcast({ type: 'download:start', total: allImages.length });

      const downloader = new Downloader({ outputDir: finalOutputDir });

      for (const img of allImages) {
        if (job.cancelled) break;

        const result = await downloader.download(img);
        job.stats = downloader.stats;
        broadcast({ type: 'stats', stats: job.stats });

        if (result.status === 'downloaded') {
          const webPath = '/output/' + path.relative(finalOutputDir, result.filepath).replace(/\\/g, '/');
          const enriched = { ...img, localPath: webPath };
          job.images.push(enriched);
          broadcast({ type: 'image', image: enriched });
          addLog('success', `↓ ${img.title || img.url.split('/').pop()}`);
        } else if (result.status === 'failed') {
          addLog('warn', `✗ ${result.error}`);
        }

        await sleep(150);
      }
    }

    const duration = Date.now() - startTime;
    job.running = false;
    job.currentSource = null;
    job.duration = duration;
    job.completedAt = new Date().toISOString();

    if (job.cancelled) {
      broadcast({ type: 'cancelled' });
      addLog('warn', 'Scrape cancelled by user.');
    } else {
      broadcast({ type: 'complete', stats: job.stats, duration });
      addLog('success', `Done! ${job.stats.downloaded} downloaded, ${job.stats.failed} failed, ${job.stats.skipped} skipped.`);
    }
  })();
});

// Cancel running scrape
app.delete('/api/scrape', (req: Request, res: Response) => {
  if (job.running) {
    job.cancelled = true;
    res.json({ cancelled: true });
  } else {
    res.status(400).json({ error: 'No scrape job is currently running' });
  }
});

// Reset job state
app.post('/api/reset', (_req: Request, res: Response) => {
  job.running = false;
  job.cancelled = true;
  job.currentSource = null;
  broadcast({ type: 'reset' });
  res.json({ reset: true });
});

// SSE endpoint for real-time updates
app.get('/api/events', (req: Request, res: Response) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();

  clients.add(res);

  // Send current state immediately on connect
  res.write(`event: connected\ndata: ${JSON.stringify({ type: 'connected', state: job })}\n\n`);

  // Heartbeat every 20s
  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch (err) {
      clearInterval(heartbeat);
      clients.delete(res);
    }
  }, 20_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(res);
  });
});

// Gallery endpoint
app.get('/api/gallery', async (req: Request, res: Response) => {
  try {
    const sourceFilter = req.query.source as string | undefined;
    const categoryFilter = req.query.category as string | undefined;

    const images: {
      webPath: string;
      filename: string;
      source: string;
      category: string;
      size: number;
      mtime: string;
    }[] = [];

    const baseOutputDir = process.env.OUTPUT_DIR || './output';

    if (await fs.pathExists(baseOutputDir)) {
      const sources = await fs.readdir(baseOutputDir);

      for (const source of sources) {
        if (sourceFilter && source !== sourceFilter) continue;

        const sourcePath = path.join(baseOutputDir, source);
        const sourceStat = await fs.stat(sourcePath);

        if (!sourceStat.isDirectory()) continue;

        const categories = await fs.readdir(sourcePath);

        for (const category of categories) {
          if (categoryFilter && category !== categoryFilter) continue;

          const categoryPath = path.join(sourcePath, category);
          const categoryStat = await fs.stat(categoryPath);

          if (!categoryStat.isDirectory()) continue;

          const files = await fs.readdir(categoryPath);

          for (const file of files) {
            if (!/\.(jpg|jpeg|png|webp|gif)$/i.test(file)) continue;

            const filePath = path.join(categoryPath, file);
            const stat = await fs.stat(filePath);

            images.push({
              webPath: `/output/${source}/${category}/${file}`,
              filename: file,
              source,
              category,
              size: stat.size,
              mtime: stat.mtime.toISOString(),
            });
          }
        }
      }
    }

    // Sort by mtime desc, limit to 200
    images.sort((a, b) => new Date(b.mtime).getTime() - new Date(a.mtime).getTime());
    const limited = images.slice(0, 200);

    res.json({ images: limited, total: images.length });
  } catch (err) {
    console.error('Gallery error:', err);
    res.status(500).json({ error: 'Failed to load gallery' });
  }
});

// ─── Server Start ───────────────────────────────────────────────────────────────

const PORT = parseInt(process.env.UI_PORT || '4000');
app.listen(PORT, () => {
  console.log(`\n🇧🇩  BD Image Scraper UI → http://localhost:${PORT}\n`);
});