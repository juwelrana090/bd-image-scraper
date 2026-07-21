Found the issues. Looking at timestamps and logs:

1. **News scrapers finish in `<1 second`** → modern JS-heavy sites (Prothom Alo, Daily Star etc.) don't include images in initial HTML — cheerio scraper gets empty page
2. **Wikimedia/Openverse silently fail** — catch blocks return `[]` without logging the actual error, so it shows `0 images` with ✓ instead of showing the real error
3. **Double filter killing results** — `faceMode` already sets `category='face'` which makes scrapers search for face images, but THEN a second `isFaceRelated()` filter removes Bengali-titled images (Wikimedia titles use underscores, Bengali characters, etc.)

---

````
# BD Scraper UI — Fix Scraping Issues

## Root causes identified:

1. Silent failures: Wikimedia/Openverse catch blocks do `break` without
   logging the error → shows "0 images" with ✓ instead of showing the error
2. Double filtering: faceMode already sets category='face' which makes
   scrapers use face-specific queries. The additional isFaceRelated() filter
   in route.ts then removes everything when titles are in Bengali/use underscores
3. News scrapers useless for face mode: JS-rendered sites return 0 images
   via cheerio. When faceMode=true they should be skipped automatically
4. Missing test/debug endpoint: no way to verify which sources actually work

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
## FIX 1 — app/api/scrape/route.ts
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

### 1A. Remove the redundant isFaceRelated post-filter
When faceMode=true, the category is already set to 'face' which makes
each scraper use its own face-specific search query. The post-filter
is redundant AND harmful (breaks Bengali titles).

Replace the filtered block in runScrape():
```ts
// OLD (breaks when titles are in Bengali or contain underscores):
// const filtered = faceMode
//   ? imgs.filter((img) => isFaceRelated(img.title + " " + img.alt))
//   : imgs;

// NEW: Trust each scraper's own category query
const filtered = imgs;
allImages.push(...filtered);
jobState.sourceDone[key] = { count: filtered.length };
````

### 1B. Skip news scrapers when faceMode=true

News scrapers use cheerio on JS-rendered sites and return 0 for face images.
Skip them automatically when faceMode is enabled.

Define which scrapers work well in face mode:

```ts
// API-based scrapers that actually support face image search
const FACE_MODE_SOURCES = new Set([
  "wikimedia",
  "openverse",
  "pexels",
  "pixabay",
  "unsplash",
]);

// News scrapers that use cheerio HTML parsing (skip in face mode)
const NEWS_SCRAPERS = new Set([
  "prothomalo",
  "dailystar",
  "bdnews24",
  "banglatribune",
  "jugantor",
]);
```

In the source loop, skip news scrapers when faceMode:

```ts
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

  // ... rest of loop unchanged
```

### 1C. Add elapsed time logging per source

```ts
const srcStart = Date.now();
// ... after getImageUrls:
const elapsed = ((Date.now() - srcStart) / 1000).toFixed(1);
addLog("success", `${key}: ${filtered.length} images found (${elapsed}s)`);
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## FIX 2 — lib/scrapers/WikimediaScraper.ts

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Replace the silent catch block with proper error logging:

```ts
} catch (err) {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(`[Wikimedia] page ${page} failed: ${msg}`);
  // Re-throw so the caller's try/catch can handle and log it properly
  if (images.length === 0) throw new Error(`Wikimedia API failed: ${msg}`);
  break; // If we already have some images, keep them
}
```

Also reduce the minimum quality filters to get more results:

```ts
// OLD:
// if (info.width < 250) continue;
// if (info.size  < 8_000) continue;

// NEW — more permissive:
if (info.width < 100) continue; // only skip very tiny images
if (info.size < 2_000) continue; // only skip < 2KB (trackers)
```

Also add more face-specific search queries to categories:

```ts
private readonly _categories: Record<string, string> = {
  people:      'bangladeshi people',
  women:       'bangladeshi women',
  rural:       'rural Bangladesh',
  dhaka:       'Dhaka Bangladesh people',
  festival:    'Bangladesh festival',
  traditional: 'Bangladesh traditional',
  workers:     'Bangladesh workers',
  portrait:    'Bangladesh portrait',
  face:        'Bangladesh portrait',          // simpler query = more results
  headshot:    'bangladesh person portrait',
  nid:         'bangladeshi portrait photo',
  children:    'bangladesh children',
};
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## FIX 3 — lib/scrapers/OpenverseScraper.ts

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Replace silent catch with proper error:

```ts
} catch (err) {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(`[Openverse] page ${page} failed: ${msg}`);
  if (images.length === 0) throw new Error(`Openverse API failed: ${msg}`);
  break;
}
```

Simplify the face category query:

```ts
face:     'bangladeshi portrait',         // shorter = more results
headshot: 'bangladesh person',
nid:      'bangladeshi identity',
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## FIX 4 — app/api/test/route.ts (new file)

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Create `app/api/test/route.ts` to diagnose which sources work:

```ts
import { NextResponse } from "next/server";
import { createScraper, scraperRegistry } from "@/lib/scrapers";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const results: Record<
    string,
    {
      status: "ok" | "error" | "skip";
      count?: number;
      error?: string;
      ms?: number;
    }
  > = {};

  // Test only free API sources (skip news scrapers and key-required)
  const testSources = ["wikimedia", "openverse"];

  for (const key of testSources) {
    const start = Date.now();
    try {
      const scraper = createScraper(key);
      const imgs = await scraper.getImageUrls({
        category: "people",
        limit: 3, // just 3 to test quickly
      });
      results[key] = {
        status: "ok",
        count: imgs.length,
        ms: Date.now() - start,
      };
    } catch (err) {
      results[key] = {
        status: "error",
        error: err instanceof Error ? err.message : String(err),
        ms: Date.now() - start,
      };
    }
  }

  return NextResponse.json(results);
}
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## FIX 5 — app/page.tsx — Auto-deselect news scrapers in face mode

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

When user enables Face Mode, automatically deselect news scrapers
and select only API-based scrapers. Add this to the faceMode toggle:

In the Face Mode checkbox `onChange` handler:

```tsx
onChange={e => {
  const checked = e.target.checked;
  if (checked) {
    // Face mode: only select API-based scrapers that work
    const faceModeSources = ['wikimedia', 'openverse', 'pexels', 'pixabay', 'unsplash'];
    const available = sources
      .filter(s => faceModeSources.includes(s.key) && (!s.requiresKey || s.keyConfigured))
      .map(s => s.key);
    update({ faceMode: true, selectedSources: available });
  } else {
    // Normal mode: restore all free sources
    const freeSources = sources
      .filter(s => !s.disabled && (!s.requiresKey || s.keyConfigured))
      .map(s => s.key);
    update({ faceMode: false, selectedSources: freeSources });
  }
}}
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## FIX 6 — Add "Test Sources" button to UI

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Add a Test button in the sidebar below the sources list.
When clicked, calls /api/test and shows results in a small modal.

Add to app/page.tsx sidebar section:

```tsx
{
  /* Test button */
}
<div>
  <button
    onClick={async () => {
      const res = await fetch("/api/test");
      const data = await res.json();
      const msg = Object.entries(data)
        .map(
          ([k, v]: [string, any]) =>
            `${k}: ${
              v.status === "ok"
                ? `✓ ${v.count} images (${v.ms}ms)`
                : `✗ ${v.error}`
            }`,
        )
        .join("\n");
      alert("Source Test Results:\n\n" + msg);
    }}
    className="w-full py-2 rounded-md text-xs border border-[#30363d]
               text-[#8b949e] hover:border-[#006A4E] hover:text-[#c9d1d9]
               transition-colors"
  >
    🔍 Test Sources
  </button>
</div>;
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## FIX 7 — Source pills: handle 'skip' status

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

In components/SourcePills.tsx, add styling for skipped sources:

```tsx
const isSkipped = done?.error?.includes("skipped");

const bg = isSkipped
  ? "#1a1a2d"
  : hasError
    ? "#2d1010"
    : isDone
      ? "#0d2818"
      : isActive
        ? "#0d1f2d"
        : "#21262d";

const color = isSkipped
  ? "#58a6ff"
  : hasError
    ? "#f85149"
    : isDone
      ? "#3fb950"
      : isActive
        ? "#58a6ff"
        : "#8b949e";

const icon = isSkipped
  ? "⊘ "
  : hasError
    ? "✗ "
    : isDone
      ? "✓ "
      : isActive
        ? "⟳ "
        : "";
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## FIX 8 — hooks/useScraper.ts: handle source:skip event

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Add SSE handler for the new source:skip event:

```ts
sse.addEventListener("source:skip", (e: Event) => {
  const ev = JSON.parse((e as MessageEvent).data);
  setState((prev) => ({
    ...prev,
    sourceDone: {
      ...prev.sourceDone,
      [ev.source]: { count: 0, error: "skipped (face mode)" },
    },
  }));
});
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## VERIFY

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1. npm run dev

2. Click "🔍 Test Sources" → should show:
   wikimedia: ✓ 3 images (1200ms)
   openverse: ✓ 3 images (800ms)
   (or show the real error if network is blocked)

3. Enable Face-Only Mode → should auto-select only:
   wikimedia, openverse (+ pexels/pixabay/unsplash if keys set)
   News scrapers should be automatically deselected

4. Start Scraping → logs should show:
   prothomalo: skipped (face mode) ← ⊘ pill
   dailystar: skipped (face mode) ← ⊘ pill
   wikimedia: ✓ 15 images (2.3s) ← ✓ pill with count
   openverse: ✓ 42 images (3.1s) ← ✓ pill with count

5. If wikimedia/openverse still show errors, the Test Sources button
   will reveal the actual error message (timeout, DNS, etc.)

```

---

**Key insight:** the previous code was applying `isFaceRelated()` as a second filter after the scrapers already searched for faces using face-specific queries. Wikimedia searching `"Bangladesh portrait"` already returns portrait images — filtering them again by English keywords then removes Bengali-titled results like `"Bangladeshi_four_years_old_girl_smiling_(01).jpg"` even though it's clearly a face image. Removing the double filter and auto-skipping news scrapers in face mode will fix the 0-result problem immediately.
```
