Here are the **2 genuinely free options** — one needs a free key (Pixabay, 3M req/month), one needs zero setup at all (Openverse):

---

## Option A — Openverse (totally free, zero setup, works right now)

```bash
# Test it NOW, no config needed:
curl "https://api.openverse.org/v1/images/?q=bangladeshi+people&page_size=5" | head -50
```

## Option B — Pixabay (free key, 200 images per request, best quality)

Register at **https://pixabay.com/api/docs/** → click "Get API Key" → email verify → done. No credit card, never expires, 3 million requests/month free.

---

## Code — add both scrapers

Create `src/OpenverseScraper.ts`:

```typescript
import axios from "axios";
import { sleep } from "./utils";
import type { ScrapeOptions, ImageRecord } from "./types";
import { BaseScraper } from "./BaseScraper";

interface OpenverseImage {
  id: string;
  title: string;
  url: string;
  foreign_landing_url: string;
  width: number;
  height: number;
}
interface OpenverseResponse {
  count: number;
  next: string | null;
  results: OpenverseImage[];
}

export class OpenverseScraper extends BaseScraper {
  private readonly _categories: Record<string, string> = {
    people: "bangladeshi people",
    women: "bangladesh women",
    rural: "bangladesh village",
    dhaka: "dhaka bangladesh",
    festival: "bangladesh festival",
    traditional: "bangladesh traditional dress",
    workers: "bangladesh workers",
    portrait: "bangladesh portrait",
    children: "bangladesh children",
  };

  constructor() {
    super({ name: "Openverse", baseUrl: "https://openverse.org" });
  }

  get categories(): Record<string, string> {
    return this._categories;
  }

  async getImageUrls({
    category,
    limit,
  }: ScrapeOptions): Promise<ImageRecord[]> {
    const query = this._categories[category] ?? this._categories["people"]!;
    const images: ImageRecord[] = [];
    const seen = new Set<string>();
    let page = 1;

    while (images.length < limit) {
      const res = await axios.get<OpenverseResponse>(
        "https://api.openverse.org/v1/images/",
        {
          params: {
            q: query,
            page_size: Math.min(50, limit - images.length),
            page,
            license_type: "all",
            mature: "false",
          },
          headers: { "User-Agent": "BDImageScraper/1.0" },
        },
      );

      const results = res.data.results ?? [];
      if (results.length === 0) break;

      for (const img of results) {
        if (images.length >= limit) break;
        if (!img.url || seen.has(img.url)) continue;
        if (img.width && img.width < 200) continue; // skip tiny

        seen.add(img.url);
        images.push({
          url: img.url,
          alt: img.title || query,
          title: img.title || query,
          source: this.name,
          category,
          pageUrl: img.foreign_landing_url || img.url,
          scrapedAt: new Date().toISOString(),
        });
      }

      if (!res.data.next) break;
      page++;
      if (images.length < limit) await sleep(400);
    }

    return images;
  }
}
```

Create `src/PixabayScraper.ts`:

```typescript
import axios from "axios";
import { sleep } from "./utils";
import type { ScrapeOptions, ImageRecord } from "./types";
import { BaseScraper } from "./BaseScraper";

interface PixabayHit {
  id: number;
  pageURL: string;
  tags: string;
  largeImageURL: string;
  webformatURL: string;
  imageWidth: number;
  imageHeight: number;
}
interface PixabayResponse {
  totalHits: number;
  hits: PixabayHit[];
}

export class PixabayScraper extends BaseScraper {
  private readonly _categories: Record<string, string> = {
    people: "bangladeshi people",
    women: "bangladesh women",
    men: "bangladesh men",
    rural: "bangladesh village",
    dhaka: "dhaka bangladesh",
    festival: "bangladesh eid festival",
    traditional: "bangladesh traditional",
    workers: "bangladesh workers",
    children: "bangladesh children",
    portrait: "bangladesh portrait",
  };

  constructor() {
    super({ name: "Pixabay", baseUrl: "https://pixabay.com" });
  }

  get categories(): Record<string, string> {
    return this._categories;
  }

  async getImageUrls({
    category,
    limit,
  }: ScrapeOptions): Promise<ImageRecord[]> {
    const apiKey = process.env["PIXABAY_API_KEY"];
    if (!apiKey)
      throw new Error(
        "Pixabay requires PIXABAY_API_KEY in .env\n" +
          "→ Free (no credit card): https://pixabay.com/api/docs/",
      );

    const query = this._categories[category] ?? this._categories["people"]!;
    const images: ImageRecord[] = [];
    const seen = new Set<string>();
    let page = 1;

    while (images.length < limit) {
      const res = await axios.get<PixabayResponse>("https://pixabay.com/api/", {
        params: {
          key: apiKey,
          q: query,
          image_type: "photo",
          per_page: Math.min(200, limit - images.length), // max 200
          page,
          safesearch: "true",
        },
      });

      const hits = res.data.hits ?? [];
      if (hits.length === 0) break;

      for (const hit of hits) {
        if (images.length >= limit) break;
        const url = hit.largeImageURL || hit.webformatURL;
        if (!url || seen.has(url)) continue;

        seen.add(url);
        images.push({
          url,
          alt: hit.tags,
          title: hit.tags,
          source: this.name,
          category,
          pageUrl: hit.pageURL,
          scrapedAt: new Date().toISOString(),
        });
      }

      if (hits.length < 200) break;
      page++;
      if (images.length < limit) await sleep(300);
    }

    return images;
  }
}
```

Now update `src/index.ts` — add to imports and registry:

```typescript
import { OpenverseScraper } from "./OpenverseScraper";
import { PixabayScraper } from "./PixabayScraper";

export const scraperRegistry = {
  // ... existing scrapers ...
  openverse: OpenverseScraper, // ← FREE, no key
  pixabay: PixabayScraper, // ← FREE key, pixabay.com/api/docs
};
```

Add to `.env`:

```env
# Free key at https://pixabay.com/api/docs/ (no credit card)
PIXABAY_API_KEY=your_pixabay_key_here
```

Also **disable the broken Google scraper** with a clear message. In `src/GoogleImagesScraper.ts`, replace `getImageUrls` body with:

```typescript
async getImageUrls(_opts: ScrapeOptions): Promise<ImageRecord[]> {
  throw new Error(
    'Google Custom Search API is permanently closed to new projects (2025).\n' +
    'Use these free alternatives instead:\n' +
    '  node dist/index.js scrape -s openverse   (no key needed)\n' +
    '  node dist/index.js scrape -s pixabay      (free key: pixabay.com/api/docs)\n' +
    '  node dist/index.js scrape -s wikimedia    (no key needed)',
  );
}
```

---

## Test right now (zero setup):

```bash
npm run build
node dist/index.js scrape -s openverse -c people -l 20 --verbose
```

Openverse will pull images immediately. Pixabay is better quality once you grab the free key.

````
# BD Image Scraper — Free Scrapers + Full Web UI

## Project context
TypeScript project. All scrapers flat in `src/`. Entry: `src/index.ts`.
Exports: `scraperRegistry`, `createScraper` from `src/index.ts`.
Do NOT modify any existing news scrapers (ProthomAlo, DailyStar, etc.).

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
## PART 1 — Free Image Scrapers
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

### 1A. Create src/OpenverseScraper.ts (FREE — zero setup)

API: GET https://api.openverse.org/v1/images/
Params: q, page_size (max 50), page, license_type='all', mature='false'
Header: User-Agent: BDImageScraper/1.0

Response types:
```ts
interface OpenverseImage {
  id: string; title: string; url: string;
  foreign_landing_url: string; width: number; height: number;
}
interface OpenverseResponse {
  count: number; next: string | null; results: OpenverseImage[];
}
````

Rules:

- No API key required
- Skip images where width < 200
- Paginate via `res.data.next` (null = no more pages)
- sleep(400) between pages
- Use `img.foreign_landing_url || img.url` as pageUrl

Category map:

```ts
{
  people: 'bangladeshi people', women: 'bangladesh women',
  rural: 'bangladesh village', dhaka: 'dhaka bangladesh',
  festival: 'bangladesh festival', traditional: 'bangladesh traditional dress',
  workers: 'bangladesh workers', portrait: 'bangladesh portrait',
  children: 'bangladesh children',
}
```

Constructor: `super({ name: 'Openverse', baseUrl: 'https://openverse.org' })`

### 1B. Create src/PixabayScraper.ts (FREE key — pixabay.com/api/docs)

API: GET https://pixabay.com/api/
Params: key, q, image_type='photo', per_page (max 200), page, safesearch='true'

Response types:

```ts
interface PixabayHit {
  id: number;
  pageURL: string;
  tags: string;
  largeImageURL: string;
  webformatURL: string;
  imageWidth: number;
  imageHeight: number;
}
interface PixabayResponse {
  totalHits: number;
  hits: PixabayHit[];
}
```

Rules:

- Read key from process.env['PIXABAY_API_KEY']
- If missing throw: 'Pixabay requires PIXABAY_API_KEY in .env\n→ Free (no credit card): https://pixabay.com/api/docs/'
- Use `hit.largeImageURL || hit.webformatURL` as url
- Use `hit.tags` as both title and alt
- per_page = min(200, remaining); paginate while hits.length === 200
- sleep(300) between pages

Category map: same keys as Openverse but values:

```ts
{
  people: 'bangladeshi people', women: 'bangladesh women',
  men: 'bangladesh men', rural: 'bangladesh village',
  dhaka: 'dhaka bangladesh', festival: 'bangladesh eid festival',
  traditional: 'bangladesh traditional', workers: 'bangladesh workers',
  children: 'bangladesh children', portrait: 'bangladesh portrait',
}
```

Constructor: `super({ name: 'Pixabay', baseUrl: 'https://pixabay.com' })`

### 1C. Fix src/GoogleImagesScraper.ts

Replace the entire getImageUrls() body with:

```ts
async getImageUrls(_opts: ScrapeOptions): Promise<ImageRecord[]> {
  throw new Error(
    'Google Custom Search API is permanently closed to new GCP projects (2025).\n' +
    'Use free alternatives:\n' +
    '  -s openverse   (no key needed)\n' +
    '  -s pixabay     (free key: https://pixabay.com/api/docs)\n' +
    '  -s wikimedia   (no key needed)'
  );
}
```

### 1D. Update src/index.ts

Add imports:

```ts
import { OpenverseScraper } from "./OpenverseScraper";
import { PixabayScraper } from "./PixabayScraper";
```

Add to scraperRegistry (keep all existing entries):

```ts
openverse: OpenverseScraper,
pixabay:   PixabayScraper,
```

### 1E. Update .env.example

Add:

```env
# Pixabay — free, no credit card: https://pixabay.com/api/docs
PIXABAY_API_KEY=your_pixabay_key_here
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## PART 2 — Web UI Server

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

### 2A. Install deps

Add to package.json and run npm install:

- dependencies: "express": "^4.18.2", "cors": "^2.8.5"
- devDependencies: "@types/express": "^4.17.21", "@types/cors": "^2.8.17"

### 2B. Create src/server.ts

Full implementation:

```ts
import "dotenv/config";
import express, { Request, Response } from "express";
import cors from "cors";
import path from "path";
import fs from "fs-extra";
import { scraperRegistry, createScraper } from "./index";
import { Downloader } from "./Downloader";
import { sleep } from "./utils";
import type { ImageRecord, DownloadStats } from "./types";

// ── Types ──────────────────────────────────────────────────────────────────────
interface LogEntry {
  level: "info" | "success" | "error" | "warn";
  message: string;
  timestamp: string;
}
interface JobState {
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

// ── State ──────────────────────────────────────────────────────────────────────
let job: JobState = {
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
const clients = new Set<Response>();

// ── SSE helpers ────────────────────────────────────────────────────────────────
function broadcast(event: Record<string, unknown>) {
  const data = `data: ${JSON.stringify(event)}\n\n`;
  clients.forEach((c) => c.write(data));
}
function addLog(level: LogEntry["level"], message: string) {
  const entry: LogEntry = {
    level,
    message,
    timestamp: new Date().toISOString(),
  };
  job.log.push(entry);
  if (job.log.length > 300) job.log.shift();
  broadcast({ type: "log", ...entry });
}

// ── Source env-key map ─────────────────────────────────────────────────────────
const SOURCE_ENV_KEYS: Record<string, string> = {
  google: "GOOGLE_API_KEY",
  pexels: "PEXELS_API_KEY",
  unsplash: "UNSPLASH_ACCESS_KEY",
  pixabay: "PIXABAY_API_KEY",
};

// ── App ────────────────────────────────────────────────────────────────────────
const app = express();
app.use(cors());
app.use(express.json());

// Serve UI
const UI_PATH = path.join(__dirname, "..", "ui", "index.html");
app.get("/", (_req, res) => res.sendFile(UI_PATH));

// Serve downloaded images
const outputDir = path.resolve(process.env["OUTPUT_DIR"] || "./output");
app.use("/output", express.static(outputDir));

// ── GET /api/sources ───────────────────────────────────────────────────────────
app.get("/api/sources", (_req, res) => {
  const result = Object.entries(scraperRegistry).map(([key, Ctor]) => {
    const s = new Ctor();
    const envKey = SOURCE_ENV_KEYS[key] ?? null;
    return {
      key,
      name: s.name,
      categories: Object.keys(s.categories),
      requiresKey: !!envKey,
      keyConfigured: envKey ? !!process.env[envKey] : false,
      envKey,
    };
  });
  res.json(result);
});

// ── GET /api/status ────────────────────────────────────────────────────────────
app.get("/api/status", (_req, res) => res.json(job));

// ── POST /api/scrape ───────────────────────────────────────────────────────────
app.post("/api/scrape", async (req, res) => {
  if (job.running)
    return res.status(409).json({ error: "Job already running" });

  const {
    sources,
    category,
    limit,
    outputDir: reqOut,
  } = req.body as {
    sources: string[];
    category: string;
    limit: number;
    outputDir?: string;
  };
  if (!sources?.length)
    return res.status(400).json({ error: "sources required" });

  const outDir = path.resolve(
    reqOut || process.env["OUTPUT_DIR"] || "./output",
  );

  // Reset state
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

  // Fire and forget
  (async () => {
    const startTime = Date.now();
    await fs.ensureDir(outDir);
    broadcast({ type: "start", jobId: job.jobId, sources, category, limit });
    addLog(
      "info",
      `Scraping: [${sources.join(", ")}] | category: ${category} | limit: ${limit}`,
    );

    const allImages: ImageRecord[] = [];

    for (let i = 0; i < sources.length; i++) {
      if (job.cancelled) break;
      const key = sources[i]!;
      job.currentSource = key;
      broadcast({ type: "source:start", source: key });
      addLog("info", `Scraping ${key}...`);

      try {
        const scraper = createScraper(key);
        const imgs = await scraper.getImageUrls({ category, limit });
        allImages.push(...imgs);
        broadcast({ type: "source:done", source: key, count: imgs.length });
        addLog("success", `${key}: ${imgs.length} images found`);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message.split("\n")[0] : String(err);
        broadcast({ type: "source:error", source: key, error: msg });
        addLog("error", `${key} failed: ${msg}`);
      }

      if (i < sources.length - 1 && !job.cancelled) await sleep(1200);
    }

    if (!job.cancelled) {
      addLog("info", `Downloading ${allImages.length} images...`);
      broadcast({ type: "download:start", total: allImages.length });

      const downloader = new Downloader({ outputDir: outDir });

      for (const img of allImages) {
        if (job.cancelled) break;
        const result = await downloader.download(img);
        job.stats = downloader.stats;
        broadcast({ type: "stats", stats: job.stats });

        if (result.status === "downloaded") {
          const webPath =
            "/output/" +
            path.relative(outDir, result.filepath).replace(/\\/g, "/");
          const enriched = { ...img, localPath: webPath };
          job.images.push(enriched);
          broadcast({ type: "image", image: enriched });
          addLog("success", `↓ ${img.title || img.url.split("/").pop()}`);
        } else if (result.status === "failed") {
          addLog("warn", `✗ ${result.error}`);
        }
        await sleep(100);
      }
    }

    job.running = false;
    job.currentSource = null;
    job.duration = Date.now() - startTime;
    job.completedAt = new Date().toISOString();

    if (job.cancelled) {
      broadcast({ type: "cancelled" });
      addLog("warn", "Scrape cancelled.");
    } else {
      broadcast({ type: "complete", stats: job.stats, duration: job.duration });
      addLog(
        "success",
        `Done! ↓${job.stats.downloaded} ✗${job.stats.failed} ⊘${job.stats.skipped}`,
      );
    }
  })();
});

// ── DELETE /api/scrape ─────────────────────────────────────────────────────────
app.delete("/api/scrape", (_req, res) => {
  job.cancelled = true;
  res.json({ cancelled: true });
});

// ── GET /api/events (SSE) ──────────────────────────────────────────────────────
app.get("/api/events", (req, res) => {
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();
  clients.add(res);
  res.write(`data: ${JSON.stringify({ type: "connected", state: job })}\n\n`);
  const hb = setInterval(() => res.write(": ping\n\n"), 20_000);
  req.on("close", () => {
    clearInterval(hb);
    clients.delete(res);
  });
});

// ── GET /api/gallery ───────────────────────────────────────────────────────────
app.get("/api/gallery", async (req, res) => {
  const { source = "", category = "" } = req.query as Record<string, string>;
  const exts = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);
  const files: {
    webPath: string;
    filename: string;
    source: string;
    category: string;
    size: number;
    mtime: string;
  }[] = [];

  async function walk(dir: string) {
    if (!(await fs.pathExists(dir))) return;
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) await walk(full);
      else if (exts.has(path.extname(e.name).toLowerCase())) {
        const rel = path.relative(outputDir, full).replace(/\\/g, "/");
        const parts = rel.split("/");
        const src = parts[0] ?? "";
        const cat = parts[1] ?? "";
        if (source && src !== source) return;
        if (category && cat !== category) return;
        const stat = await fs.stat(full);
        files.push({
          webPath: "/output/" + rel,
          filename: e.name,
          source: src.replace(/_/g, " "),
          category: cat,
          size: stat.size,
          mtime: stat.mtime.toISOString(),
        });
      }
    }
  }

  await walk(outputDir);
  files.sort((a, b) => b.mtime.localeCompare(a.mtime));
  res.json({ images: files.slice(0, 300), total: files.length });
});

// ── Start ──────────────────────────────────────────────────────────────────────
const PORT = parseInt(process.env["UI_PORT"] || "4000");
app.listen(PORT, () => {
  console.log(`\n🇧🇩  BD Image Scraper UI  →  http://localhost:${PORT}\n`);
  console.log(`   Free sources ready:  openverse, wikimedia`);
  console.log(`   With key:            pixabay (pixabay.com/api/docs)\n`);
});
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## PART 3 — Web UI (ui/index.html)

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Create folder `ui/` at project root.
Create `ui/index.html` — single self-contained file.
Uses only CDN: Alpine.js 3.x + no CSS framework (all custom CSS).

### CSS variables

```css
:root {
  --bg: #0d1117;
  --surface: #161b22;
  --surface2: #21262d;
  --border: #30363d;
  --green: #006a4e;
  --green-lit: #00c896;
  --red: #f42a41;
  --text: #c9d1d9;
  --muted: #8b949e;
  --success: #3fb950;
  --warn: #d29922;
  --error: #f85149;
  --info: #58a6ff;
}
* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}
body {
  background: var(--bg);
  color: var(--text);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  font-size: 14px;
  height: 100vh;
  display: flex;
  flex-direction: column;
}
```

### Layout structure

```html
<body x-data="app()" x-init="init()">
  <!-- NAVBAR -->
  <nav>🇧🇩 BD Image Scraper | status badge | total downloaded count</nav>

  <!-- BODY: sidebar + main -->
  <div style="display:flex; flex:1; overflow:hidden">
    <!-- SIDEBAR 280px fixed -->
    <aside>
      <h3>Sources</h3>
      <!-- source checklist with FREE / key✓ / no key badges -->

      <h3>Settings</h3>
      <!-- category select, limit input, output dir input -->

      <!-- Start / Stop buttons -->
    </aside>

    <!-- MAIN -->
    <main style="flex:1; overflow-y:auto; padding:16px">
      <!-- Tabs: ⬇ Live Scrape | 🖼 Gallery -->

      <!-- LIVE SCRAPE TAB -->
      <!-- Progress bar (animated green) -->
      <!-- 4 stat cards: Downloaded / Failed / Skipped / Total -->
      <!-- Current source indicator -->
      <!-- Live image grid (CSS grid, 4 cols) -->
      <!-- Activity log (last 30 lines, scrollable, color-coded) -->

      <!-- GALLERY TAB -->
      <!-- Filter bar: source + category dropdowns + Refresh button -->
      <!-- Image grid (same style) -->
      <!-- Empty state message -->
    </main>
  </div>
</body>
```

### Alpine.js data (write inside <script> at bottom of body)

```js
function app() {
  return {
    // Config
    sources: [],
    selectedSources: [],
    category: "people",
    limit: 30,
    outputDir: "./output",
    allCategories: [
      "people",
      "women",
      "men",
      "rural",
      "dhaka",
      "festival",
      "traditional",
      "workers",
      "children",
      "portrait",
    ],

    // Job state
    running: false,
    stats: { downloaded: 0, failed: 0, skipped: 0, total: 0 },
    currentSource: "",
    progressPct: 0,
    expectedTotal: 0,
    log: [], // max 30 shown
    liveImages: [], // current run images

    // Gallery
    activeTab: "scrape",
    galleryImages: [],
    gallerySourceFilter: "",
    galleryCategoryFilter: "",

    // SSE connection
    evtSource: null,

    async init() {
      await this.loadSources();
      this.connectSSE();
    },

    async loadSources() {
      const res = await fetch("/api/sources");
      this.sources = await res.json();
      // default: select all free sources
      this.selectedSources = this.sources
        .filter((s) => !s.requiresKey || s.keyConfigured)
        .map((s) => s.key);
    },

    connectSSE() {
      if (this.evtSource) this.evtSource.close();
      this.evtSource = new EventSource("/api/events");
      this.evtSource.onmessage = (e) => {
        const ev = JSON.parse(e.data);
        if (ev.type === "connected") {
          const s = ev.state;
          this.running = s.running;
          this.stats = s.stats;
          this.log = s.log.slice(-30);
          this.liveImages = s.images?.slice(-100) ?? [];
        }
        if (ev.type === "stats") {
          this.stats = ev.stats;
          if (this.expectedTotal > 0)
            this.progressPct = Math.round(
              (this.stats.total / this.expectedTotal) * 100,
            );
        }
        if (ev.type === "image") {
          this.liveImages.unshift(ev.image);
          if (this.liveImages.length > 200) this.liveImages.pop();
        }
        if (ev.type === "log") {
          this.log.unshift(ev);
          if (this.log.length > 30) this.log.pop();
        }
        if (ev.type === "source:start") this.currentSource = ev.source;
        if (ev.type === "start") {
          this.running = true;
          this.liveImages = [];
          this.progressPct = 0;
          this.expectedTotal = ev.sources.length * ev.limit;
        }
        if (ev.type === "complete" || ev.type === "cancelled") {
          this.running = false;
          this.currentSource = "";
          this.progressPct = ev.type === "complete" ? 100 : this.progressPct;
        }
      };
    },

    async startScrape() {
      if (!this.selectedSources.length)
        return alert("Select at least one source");
      const res = await fetch("/api/scrape", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sources: this.selectedSources,
          category: this.category,
          limit: parseInt(this.limit),
          outputDir: this.outputDir,
        }),
      });
      if (!res.ok) {
        const err = await res.json();
        alert(err.error);
      }
    },

    async stopScrape() {
      await fetch("/api/scrape", { method: "DELETE" });
    },

    async loadGallery() {
      const params = new URLSearchParams();
      if (this.gallerySourceFilter)
        params.set("source", this.gallerySourceFilter);
      if (this.galleryCategoryFilter)
        params.set("category", this.galleryCategoryFilter);
      const res = await fetch("/api/gallery?" + params);
      const data = await res.json();
      this.galleryImages = data.images;
    },

    switchTab(tab) {
      this.activeTab = tab;
      if (tab === "gallery") this.loadGallery();
    },

    logColor(level) {
      return (
        {
          info: "var(--info)",
          success: "var(--success)",
          warn: "var(--warn)",
          error: "var(--error)",
        }[level] || "var(--text)"
      );
    },

    formatTime(iso) {
      return new Date(iso).toLocaleTimeString("en", { hour12: false });
    },
  };
}
```

### Key styling rules to implement

```css
/* Navbar */
nav {
  background: var(--green);
  padding: 12px 20px;
  display: flex;
  align-items: center;
  gap: 12px;
}

/* Sidebar */
aside {
  width: 280px;
  min-width: 280px;
  background: var(--surface);
  border-right: 1px solid var(--border);
  padding: 16px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* Source item */
.source-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px;
  border-radius: 6px;
  cursor: pointer;
  border: 1px solid transparent;
}
.source-item:hover {
  background: var(--surface2);
}
.source-item.active {
  border-color: var(--green);
}

/* Badge */
.badge {
  font-size: 10px;
  padding: 2px 6px;
  border-radius: 10px;
  font-weight: 600;
  text-transform: uppercase;
}
.badge.free {
  background: #0d2818;
  color: var(--success);
}
.badge.key-ok {
  background: #0d2020;
  color: var(--info);
}
.badge.key-bad {
  background: #2d1010;
  color: var(--error);
}

/* Stat cards */
.stat-card {
  background: var(--surface2);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 12px 16px;
  text-align: center;
}
.stat-num {
  font-size: 28px;
  font-weight: 700;
}

/* Progress bar */
.progress-bar {
  height: 6px;
  background: var(--surface2);
  border-radius: 3px;
  overflow: hidden;
}
.progress-fill {
  height: 100%;
  background: var(--green-lit);
  transition: width 0.3s ease;
  border-radius: 3px;
}

/* Image grid */
.img-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: 8px;
  margin-top: 16px;
}
.img-card {
  background: var(--surface2);
  border-radius: 8px;
  overflow: hidden;
  cursor: pointer;
  transition: transform 0.15s;
  border: 1px solid var(--border);
}
.img-card:hover {
  transform: scale(1.02);
}
.img-card img {
  width: 100%;
  height: 140px;
  object-fit: cover;
  display: block;
}
.img-card .img-meta {
  padding: 6px 8px;
}
.img-card .img-title {
  font-size: 11px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-top: 4px;
}

/* Log */
.log-panel {
  background: var(--surface2);
  border-radius: 8px;
  padding: 10px;
  height: 200px;
  overflow-y: auto;
  font-family: monospace;
  font-size: 12px;
}
.log-entry {
  padding: 2px 0;
  border-bottom: 1px solid #ffffff08;
}

/* Buttons */
.btn-start {
  width: 100%;
  padding: 10px;
  background: var(--green);
  color: white;
  border: none;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}
.btn-start:hover {
  background: var(--green-lit);
}
.btn-start:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.btn-stop {
  width: 100%;
  padding: 10px;
  background: transparent;
  color: var(--red);
  border: 1px solid var(--red);
  border-radius: 8px;
  font-size: 14px;
  cursor: pointer;
}

/* Tabs */
.tab-bar {
  display: flex;
  gap: 4px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 16px;
}
.tab {
  padding: 8px 16px;
  cursor: pointer;
  border-bottom: 2px solid transparent;
  color: var(--muted);
}
.tab.active {
  color: var(--green-lit);
  border-bottom-color: var(--green-lit);
}

/* Image modal overlay on click */
/* When img-card is clicked, open image url in new tab */
```

### Image click behavior

```html
<!-- In the image card template, add: -->
<div class="img-card" @click="window.open(img.url, '_blank')"></div>
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## PART 4 — Final updates

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

### package.json scripts — add:

```json
"ui":     "npm run build && node dist/server.js",
"ui:dev": "ts-node src/server.ts"
```

### .env.example — add:

```env
# Web UI port
UI_PORT=4000
```

### tsconfig.json

Verify `include: ["src/**/*"]` covers server.ts (it should already).

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## PART 5 — Build & verify

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1. npm install
2. npm run build → must be 0 TypeScript errors
3. node dist/index.js list → must show 10 sources including openverse + pixabay
4. node dist/index.js scrape -s openverse -c people -l 5 --verbose
   → should download 5 images with no API key
5. node dist/server.js → open http://localhost:4000
   → UI loads, sources panel shows FREE badges on openverse + wikimedia
   → select openverse, click Start Scrape, images appear live in grid

```

```
