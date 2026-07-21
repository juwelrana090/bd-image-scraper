Now I can see **exactly** what's happening. The test proves:

1. ✅ SSE server works — events are sent correctly
2. ✅ `_sse` fix works — named event listeners register
3. ❌ **Race condition** — `start`, `source:start` events are broadcast **synchronously** before the browser's TCP stack delivers them. By the time the browser processes them, the events have already passed
4. ❌ **Openverse API fails** (network timeout in the environment) — returns 0 images, so stats stay 0

The reliable fix: **add polling as a guaranteed fallback** alongside SSE.

---

````
# BD Image Scraper — Fix Progress with Polling + SSE Improvements

## Root cause confirmed by testing:
1. SSE events (start, source:start) are broadcast synchronously inside
   the Node.js async IIFE. They arrive at the browser AFTER the UI has
   already set its local state. Race condition → progress stuck at 2%.
2. Some scrapers (Openverse, news sites) may fail silently with 0 images
   → download phase never starts → stats never update.
3. Fix: Add /api/status polling every 1s as guaranteed progress source.
   SSE kept only for real-time image streaming.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
## FIX 1 — src/server.ts — Broadcast start with small delay + add flush
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

### 1A. Add flush to broadcast function
Replace the broadcast function:
```ts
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
````

### 1B. Add 100ms delay before start broadcast in background async

In POST /api/scrape, at the start of the background (async () => { ... })():

```ts
(async () => {
  const finalOutputDir = customOutputDir || process.env.OUTPUT_DIR || './output';
  await fs.ensureDir(finalOutputDir);
  const startTime = Date.now();

  // Small delay so browser SSE connection processes any pending data first
  await sleep(100);

  broadcast({ type: 'start', jobId: job.jobId, sources });
  addLog('info', `Starting scrape: ${sources.join(', ')} | category: ${category} | limit: ${parsedLimit}`);
  // ... rest unchanged
```

### 1C. Add GET /api/status/live endpoint that returns compact status

Add after GET /api/status:

```ts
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
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## FIX 2 — ui/index.html — Add polling + fix all state update logic

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

### 2A. Add to appData() data object (alongside existing properties):

```js
// Polling state
_pollTimer:    null,   // setInterval handle (NOT reactive - use _ prefix)
lastLogCount:  0,      // track new log entries
```

NOTE: `_pollTimer` should NOT be in the reactive data — add it as a
property on the component after init using `this._pollTimer = null`.
Actually the simplest approach: declare it as a module-level variable
alongside `_sse`:

```js
// At the top of <script>, alongside let _sse = null:
let _sse = null;
let _pollTimer = null;
```

### 2B. Add these methods to appData():

```js
startPolling() {
  if (_pollTimer) clearInterval(_pollTimer);

  _pollTimer = setInterval(async () => {
    try {
      const res    = await fetch('/api/status/live');
      if (!res.ok) return;
      const status = await res.json();

      // Always sync these from server (source of truth)
      this.stats         = status.stats;
      this.currentSource = status.currentSource || '';
      this.scrapePhase   = status.scrapePhase;

      // Update progress based on server state
      if (status.scrapePhase === 'scraping') {
        // During scraping: progress based on sources completed
        const doneCount = Object.values(this.sourcesProgress)
          .filter(sp => sp.done).length;
        const totalSrcs = this.selectedSources.length || 1;
        this.progress = Math.max(
          this.progress,
          Math.min(48, 2 + Math.round(doneCount / totalSrcs * 46))
        );
      } else if (status.scrapePhase === 'downloading') {
        // During download: progress 50-99 based on stats
        const done  = status.stats.downloaded + status.stats.failed + status.stats.skipped;
        const total = Math.max(1, status.stats.total || done);
        this.progress = Math.min(99, Math.round(50 + done / total * 49));
      } else if (status.scrapePhase === 'done') {
        this.progress = 100;
      }

      // Sync new log entries
      const newEntries = status.log;
      if (newEntries && newEntries.length > 0) {
        const lastEntry = this.log[this.log.length - 1];
        newEntries.forEach(entry => {
          // Only add if not already in log (check by timestamp)
          if (!lastEntry || entry.timestamp > lastEntry.timestamp) {
            this.log.push(entry);
            if (this.log.length > 50) this.log.shift();
          }
        });
        // Auto-scroll log
        this.$nextTick(() => {
          const panel = document.getElementById('logPanel');
          if (panel) panel.scrollTop = panel.scrollHeight;
        });
      }

      // Stop polling when job finishes
      if (!status.running && this.running) {
        this.running   = false;
        this.progress  = status.scrapePhase === 'done' ? 100 : this.progress;
        this.stopPolling();
        // Reload gallery when done
        if (status.stats.downloaded > 0) {
          setTimeout(() => this.loadGallery(), 500);
        }
      }

    } catch (err) {
      console.warn('Poll failed:', err);
    }
  }, 1_000); // poll every 1 second
},

stopPolling() {
  if (_pollTimer) {
    clearInterval(_pollTimer);
    _pollTimer = null;
  }
},
```

### 2C. Update startScrape() — call startPolling() after successful POST:

```js
async startScrape() {
  if (!this.selectedSources.length) {
    alert('Select at least one source'); return;
  }
  if (this.running) {
    alert('Already running — click Stop first'); return;
  }

  // Set UI state immediately
  this.running         = true;
  this.scrapePhase     = 'scraping';
  this.progress        = 2;
  this.liveImages      = [];
  this.log             = [];
  this.stats           = { downloaded:0, failed:0, skipped:0, total:0 };
  this.sourcesProgress = {};
  this.expectedTotal   = this.selectedSources.length * (parseInt(this.limit) || 100);

  try {
    const res = await fetch('/api/scrape', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({
        sources:   this.selectedSources,
        category:  this.faceMode ? 'face' : this.category,
        limit:     parseInt(this.limit) || 100,
        outputDir: this.outputDir,
        faceMode:  this.faceMode,
      }),
    });

    if (res.ok) {
      // ── Start polling immediately for reliable progress updates ──────
      this.startPolling();
    } else {
      const err = await res.json();
      this.running     = false;
      this.scrapePhase = 'idle';
      this.progress    = 0;
      alert(err.error || 'Failed to start scrape');
    }
  } catch {
    this.running     = false;
    this.scrapePhase = 'idle';
    this.progress    = 0;
    alert('Network error — is the server running?');
  }
},
```

### 2D. Update stopScrape() — stop polling:

```js
async stopScrape() {
  this.stopPolling();
  await fetch('/api/scrape', { method: 'DELETE' });
  await fetch('/api/reset',  { method: 'POST' });
  this.running       = false;
  this.scrapePhase   = 'idle';
  this.currentSource = '';
},
```

### 2E. Update SSE 'complete' handler — stop polling:

```js
_sse.addEventListener("complete", (e) => {
  const ev = JSON.parse(e.data);
  this.stats = ev.stats;
  this.progress = 100;
  this.running = false;
  this.scrapePhase = "done";
  this.currentSource = "";
  this.stopPolling();
  if (ev.stats.downloaded > 0) {
    setTimeout(() => this.loadGallery(), 1000);
  }
});
```

### 2F. Fix source pills — show only selected sources with correct status:

Replace the source pills template with:

```html
<div
  x-show="running || scrapePhase === 'done'"
  style="display:flex; flex-wrap:wrap; gap:6px; margin-top:12px"
>
  <template x-for="src in selectedSources" :key="src">
    <div
      :style="`
        padding: 4px 10px;
        border-radius: 12px;
        font-size: 11px;
        font-weight: 500;
        border: 1px solid var(--border);
        background: ${
          sourcesProgress[src]?.error ? '#2d1010' :
          sourcesProgress[src]?.done  ? '#0d2818' :
          src === currentSource       ? '#0d1f2d' :
                                        'var(--surface2)'
        };
        color: ${
          sourcesProgress[src]?.error ? 'var(--error)' :
          sourcesProgress[src]?.done  ? 'var(--success)' :
          src === currentSource       ? 'var(--info)' :
                                        'var(--muted)'
        };
        transition: all 0.3s ease;
      `"
    >
      <span
        x-show="src === currentSource && !sourcesProgress[src]?.done"
        style="margin-right:3px"
        >⟳</span
      >
      <span
        x-show="sourcesProgress[src]?.done && !sourcesProgress[src]?.error"
        style="margin-right:3px"
        >✓</span
      >
      <span x-show="sourcesProgress[src]?.error" style="margin-right:3px"
        >✗</span
      >
      <span x-text="src"></span>
      <span
        x-show="sourcesProgress[src]?.collected > 0"
        x-text="' ' + (sourcesProgress[src]?.collected || 0)"
        style="opacity:0.7"
      ></span>
    </div>
  </template>
</div>
```

Also update `sourcesProgress` when `source:done` SSE fires AND when polling detects source changes:

In the `source:done` SSE handler, add:

```js
_sse.addEventListener("source:done", (e) => {
  const ev = JSON.parse(e.data);
  this.sourcesProgress[ev.source] = {
    ...(this.sourcesProgress[ev.source] || {}),
    collected: ev.count,
    done: true,
  };
  // Force object update for Alpine reactivity
  this.sourcesProgress = { ...this.sourcesProgress };
});
```

And in `source:error` handler:

```js
_sse.addEventListener("source:error", (e) => {
  const ev = JSON.parse(e.data);
  this.sourcesProgress[ev.source] = {
    ...(this.sourcesProgress[ev.source] || {}),
    error: ev.error,
    done: true,
  };
  this.sourcesProgress = { ...this.sourcesProgress };
});
```

And in `source:start` handler — also initialize the pill:

```js
_sse.addEventListener("source:start", (e) => {
  const ev = JSON.parse(e.data);
  this.currentSource = ev.source;
  this.sourcesProgress = {
    ...this.sourcesProgress,
    [ev.source]: { collected: 0, done: false, error: null },
  };
});
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## FIX 3 — Fix Openverse failing silently (network timeout)

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

In src/OpenverseScraper.ts, improve error handling to log WHY it fails:

```ts
try {
  res = await axios.get<OpenverseResponse>(
    "https://api.openverse.org/v1/images/",
    {
      params: {
        q: query,
        page_size: pageSize,
        page,
        license_type: "all",
        mature: "false",
      },
      headers: { "User-Agent": "BDImageScraper/1.0" },
      timeout: 20_000,
    },
  );
} catch (err) {
  const msg = err instanceof Error ? err.message : String(err);
  console.log(`[Openverse] page ${page} failed: ${msg}`);
  break;
}
```

Same pattern for WikimediaScraper and PixabayScraper — show the actual
error message, not just "request failed, stopping".

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## FIX 4 — Add face-specific search queries to news scrapers

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

News scrapers (ProthomAlo, DailyStar, BDNews24, BanglaTribune, Jugantor)
only have HTML category paths. When faceMode=true and category='face',
they fallback to 'bangladesh' and return mostly landscape/building images.

Fix: Add a 'face' category to all 5 news scrapers that maps to their
'entertainment' or 'people-related' section (closest to portraits):

In ProthomAloScraper.\_categories add:

```ts
face:     '/entertainment',
headshot: '/entertainment',
portrait: '/entertainment',
nid:      '/bangladesh',
```

In DailyStarScraper.\_categories add:

```ts
face:     '/arts-entertainment',
headshot: '/arts-entertainment',
portrait: '/arts-entertainment',
nid:      '/bangladesh',
```

In BDNews24Scraper.\_categories add:

```ts
face:     '/entertainment',
headshot: '/entertainment',
portrait: '/entertainment',
nid:      '/bangladesh',
```

In BanglaTribuneScraper.\_categories add:

```ts
face:        '/entertainment',
headshot:    '/entertainment',
portrait:    '/entertainment',
nid:         '/country',
```

In JugantorScraper.\_categories add:

```ts
face:     '/entertainment',
headshot: '/entertainment',
portrait: '/entertainment',
nid:      '/country-news',
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## BUILD & VERIFY

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1. npm run build → 0 errors

2. node dist/server.js

3. Open http://localhost:4000 → Open DevTools → Network tab

4. Click Start Scraping with wikimedia + openverse selected

5. Verify in Network tab:
   - /api/events → EventStream → events arriving
   - /api/status/live → polling every 1s → JSON changing

6. Verify in UI:
   - Progress bar moves every second (from polling)
   - Log panel fills with messages
   - Source pills update: ⟳ on active, ✓ when done
   - Stats cards update: Downloaded/Total numbers change
   - Images appear in grid when download phase starts

7. Test face mode:
   Select only wikimedia + openverse, enable Face Mode, limit=20
   Progress should move → images should appear (wikimedia returns portraits)

```

```
