Now I have the full picture. Two separate problems:

1. **Face mode auto-select bug** — user manually picked news scrapers, face mode toggle didn't override them. UI needs to **disable** news scraper checkboxes when face mode is on.

2. **Need more free image sources** — add Bing Images + DuckDuckGo Images (both work without any API key) + fix Google to scrape directly.

---

````
# BD Scraper UI — Add Bing/DDG/Google Direct Scrapers + Fix Face Mode UI

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
## PART 1 — New scrapers (no API key needed)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

### Create lib/scrapers/BingImagesScraper.ts

Bing Images returns image URLs in `.iusc` elements with a JSON `m` attribute.
Pagination uses `first` offset (0, 35, 70, ...).

```ts
import axios from 'axios';
import { load } from 'cheerio';
import { sleep } from '@/lib/utils';
import type { ScrapeOptions, ImageRecord } from '@/lib/types';
import { BaseScraper } from '@/lib/scrapers/BaseScraper';

interface BingImageData {
  murl: string;   // original image URL
  purl: string;   // page URL
  t:    string;   // title
}

export class BingImagesScraper extends BaseScraper {
  private readonly _categories: Record<string, string> = {
    people:      'bangladeshi people',
    women:       'bangladeshi women',
    men:         'bangladeshi men',
    face:        'bangladeshi person portrait face',
    headshot:    'bangladesh portrait headshot',
    nid:         'bangladeshi person id photo portrait',
    portrait:    'bangladesh portrait person',
    rural:       'bangladesh village people',
    dhaka:       'dhaka bangladesh people',
    festival:    'bangladesh eid festival people',
    traditional: 'bangladesh traditional dress people',
    workers:     'bangladesh workers',
    children:    'bangladesh children',
  };

  constructor() {
    super({ name: 'Bing Images', baseUrl: 'https://www.bing.com' });
  }

  get categories(): Record<string, string> { return this._categories; }

  async getImageUrls({ category, limit }: ScrapeOptions): Promise<ImageRecord[]> {
    const query  = this._categories[category] ?? this._categories['people']!;
    const images: ImageRecord[] = [];
    const seen   = new Set<string>();
    let   first  = 0;
    const PER_PAGE = 35;

    while (images.length < limit) {
      let res;
      try {
        res = await axios.get('https://www.bing.com/images/search', {
          params: {
            q:     query,
            form:  'HDRSC2',
            first: first,
            count: PER_PAGE,
            adlt:  'off',
          },
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) ' +
              'AppleWebKit/537.36 (KHTML, like Gecko) ' +
              'Chrome/122.0.0.0 Safari/537.36',
            'Accept':          'text/html,application/xhtml+xml',
            'Accept-Language': 'en-US,en;q=0.9',
            'Referer':         'https://www.bing.com/',
          },
          timeout: 20_000,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new Error(`Bing Images failed: ${msg}`);
      }

      const $     = load(res.data);
      const found: string[] = [];

      // Method 1: .iusc elements with JSON m attribute
      $('.iusc').each((_, el) => {
        if (images.length + found.length >= limit) return false;
        const m = $(el).attr('m');
        if (!m) return;
        try {
          const data: BingImageData = JSON.parse(m);
          const url = data.murl;
          if (!url || seen.has(url) || !this.isValidImageUrl(url)) return;
          seen.add(url);
          found.push(url);
          images.push({
            url,
            alt:       data.t || query,
            title:     data.t || query,
            source:    this.name,
            category,
            pageUrl:   data.purl || `https://www.bing.com/images/search?q=${encodeURIComponent(query)}`,
            scrapedAt: new Date().toISOString(),
          });
        } catch { /* skip malformed JSON */ }
      });

      // Method 2: fallback — parse murl from raw HTML if Method 1 found nothing
      if (found.length === 0) {
        const murlMatches = res.data.match(/"murl":"(https?:\/\/[^"]+)"/g) ?? [];
        for (const match of murlMatches) {
          if (images.length >= limit) break;
          const url = match.replace(/"murl":"/, '').replace(/"$/, '');
          if (!url || seen.has(url) || !this.isValidImageUrl(url)) continue;
          seen.add(url);
          images.push({
            url,
            alt:       query,
            title:     query,
            source:    this.name,
            category,
            pageUrl:   `https://www.bing.com/images/search?q=${encodeURIComponent(query)}`,
            scrapedAt: new Date().toISOString(),
          });
        }
        if (images.length === 0) break; // no results at all
      }

      console.log(`[Bing] first=${first} → ${found.length} new | total: ${images.length}`);
      if (images.length >= limit) break;

      first += PER_PAGE;
      if (first > 500) break; // Bing stops returning new results after ~500
      await sleep(600);
    }

    console.log(`[Bing] DONE — ${images.length} images`);
    return images;
  }
}
````

### Create lib/scrapers/DuckDuckGoScraper.ts

DDG requires a vqd token from an initial request, then fetches image JSON.

```ts
import axios from "axios";
import { sleep } from "@/lib/utils";
import type { ScrapeOptions, ImageRecord } from "@/lib/types";
import { BaseScraper } from "@/lib/scrapers/BaseScraper";

interface DDGImageResult {
  image: string;
  thumbnail: string;
  url: string;
  title: string;
  width: number;
  height: number;
}

interface DDGResponse {
  results: DDGImageResult[];
  next?: string;
}

export class DuckDuckGoScraper extends BaseScraper {
  private readonly _categories: Record<string, string> = {
    people: "bangladeshi people",
    women: "bangladeshi women portrait",
    men: "bangladeshi men portrait",
    face: "bangladeshi person portrait face closeup",
    headshot: "bangladesh headshot portrait",
    nid: "bangladeshi person identity portrait",
    portrait: "bangladesh portrait person",
    rural: "bangladesh village people",
    dhaka: "dhaka bangladesh people street",
    festival: "bangladesh festival eid people",
    traditional: "bangladesh traditional saree dress",
    workers: "bangladesh workers garment",
    children: "bangladesh children school",
  };

  constructor() {
    super({ name: "DuckDuckGo", baseUrl: "https://duckduckgo.com" });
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

    // Step 1: Get vqd token (required for image API)
    let vqd: string;
    try {
      const initRes = await axios.get("https://duckduckgo.com/", {
        params: { q: query },
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          Accept: "text/html",
          "Accept-Language": "en-US,en;q=0.9",
        },
        timeout: 15_000,
      });
      const match = (initRes.data as string).match(/vqd=["']?([\d-]+)["']?/);
      if (!match?.[1])
        throw new Error("Could not extract vqd token from DuckDuckGo");
      vqd = match[1];
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`DuckDuckGo init failed: ${msg}`);
    }

    // Step 2: Paginate image results
    let offset = 0;

    while (images.length < limit) {
      let res;
      try {
        res = await axios.get<DDGResponse>("https://duckduckgo.com/i.js", {
          params: {
            q,
            o: "json",
            p: "-1",
            s: offset,
            u: "bing",
            f: ",,,,,",
            l: "us-en",
            vqd,
          },
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
            Accept: "application/json",
            "Accept-Language": "en-US,en;q=0.9",
            Referer: "https://duckduckgo.com/",
          },
          timeout: 15_000,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new Error(`DuckDuckGo images failed: ${msg}`);
      }

      const results = res.data.results ?? [];
      console.log(
        `[DDG] offset=${offset} → ${results.length} results | total: ${images.length}`,
      );

      if (results.length === 0) break;

      for (const item of results) {
        if (images.length >= limit) break;
        const url = item.image;
        if (!url || seen.has(url) || !this.isValidImageUrl(url)) continue;
        if (item.width < 100 || item.height < 100) continue;
        seen.add(url);
        images.push({
          url,
          alt: item.title || query,
          title: item.title || query,
          source: this.name,
          category,
          pageUrl: item.url || "",
          scrapedAt: new Date().toISOString(),
        });
      }

      if (!res.data.next || images.length >= limit) break;
      offset += results.length;
      await sleep(500);
    }

    console.log(`[DDG] DONE — ${images.length} images`);
    return images;
  }
}
```

### Update lib/scrapers/GoogleImagesScraper.ts — scrape google.com directly

Replace the always-throws implementation with direct HTML scraping.
Google embeds original image URLs in the page as `"ou":"URL"` JSON fields.

```ts
import axios from "axios";
import { sleep } from "@/lib/utils";
import type { ScrapeOptions, ImageRecord } from "@/lib/types";
import { BaseScraper } from "@/lib/scrapers/BaseScraper";

export class GoogleImagesScraper extends BaseScraper {
  private readonly _categories: Record<string, string> = {
    people: "bangladeshi people",
    women: "bangladeshi women portrait",
    men: "bangladeshi men portrait",
    face: "bangladeshi person face portrait",
    headshot: "bangladesh headshot portrait person",
    nid: "bangladeshi person photo identity",
    portrait: "bangladesh portrait person",
    rural: "bangladesh village people",
    dhaka: "dhaka bangladesh people",
    festival: "bangladesh eid festival celebration",
    traditional: "bangladesh traditional dress",
    workers: "bangladesh workers",
    children: "bangladesh children",
  };

  constructor() {
    super({ name: "Google Images", baseUrl: "https://www.google.com" });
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

    // Google Images uses udm=2 for image search
    let res;
    try {
      res = await axios.get("https://www.google.com/search", {
        params: { q: query, udm: "2", num: 100, hl: "en" },
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Linux; Android 10; K) " +
            "AppleWebKit/537.36 (KHTML, like Gecko) " +
            "Chrome/122.0.6261.105 Mobile Safari/537.36",
          Accept: "text/html",
          "Accept-Language": "en-US,en;q=0.9",
        },
        timeout: 20_000,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`Google Images request failed: ${msg}`);
    }

    const html = res.data as string;

    // Extract original image URLs — Google stores them as "ou":"URL" in script data
    const ouMatches = html.matchAll(/"ou"\s*:\s*"(https?:\/\/[^"]+)"/g);
    for (const match of ouMatches) {
      if (images.length >= limit) break;
      const url = match[1]!;
      if (!url || seen.has(url) || !this.isValidImageUrl(url)) continue;
      // Skip Google's own thumbnails and tracking URLs
      if (url.includes("google.com") || url.includes("gstatic.com")) continue;
      seen.add(url);
      images.push({
        url,
        alt: query,
        title: query,
        source: this.name,
        category,
        pageUrl: `https://www.google.com/search?q=${encodeURIComponent(query)}&udm=2`,
        scrapedAt: new Date().toISOString(),
      });
    }

    // Fallback: extract from data-src or imgurl params
    if (images.length < 5) {
      const imgurlMatches = html.matchAll(/imgurl=(https?%3A%2F%2F[^&"]+)/g);
      for (const match of imgurlMatches) {
        if (images.length >= limit) break;
        try {
          const url = decodeURIComponent(match[1]!);
          if (!url || seen.has(url) || !this.isValidImageUrl(url)) continue;
          if (url.includes("google.com")) continue;
          seen.add(url);
          images.push({
            url,
            alt: query,
            title: query,
            source: this.name,
            category,
            pageUrl: `https://www.google.com/search?q=${encodeURIComponent(query)}&udm=2`,
            scrapedAt: new Date().toISOString(),
          });
        } catch {
          continue;
        }
      }
    }

    console.log(`[Google] DONE — ${images.length} images`);
    return images;
  }
}
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## PART 2 — Register new scrapers

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

### Update lib/scrapers/index.ts

Add imports:

```ts
import { BingImagesScraper } from "./BingImagesScraper";
import { DuckDuckGoScraper } from "./DuckDuckGoScraper";
```

Add to scraperRegistry (put before google):

```ts
bing:        BingImagesScraper,
duckduckgo:  DuckDuckGoScraper,
google:      GoogleImagesScraper,   // now scrapes directly
```

### Update app/api/sources/route.ts

Remove `google` from disabled and update SOURCE_ENV_KEYS:

```ts
const SOURCE_ENV_KEYS: Record<string, string> = {
  // google no longer requires an API key
  pexels: "PEXELS_API_KEY",
  unsplash: "UNSPLASH_ACCESS_KEY",
  pixabay: "PIXABAY_API_KEY",
};

// Scrapers that work without any API key
const FREE_NO_KEY = new Set([
  "prothomalo",
  "dailystar",
  "bdnews24",
  "banglatribune",
  "jugantor",
  "wikimedia",
  "openverse",
  "bing",
  "duckduckgo",
  "google",
]);

export async function GET() {
  const sources = Object.entries(scraperRegistry).map(([key, Ctor]) => {
    const s = new Ctor();
    const envKey = SOURCE_ENV_KEYS[key] ?? null;
    const requiresKey = !!envKey;
    const keyConfigured = requiresKey ? !!process.env[envKey!] : false;
    const isNewsScraper = [
      "prothomalo",
      "dailystar",
      "bdnews24",
      "banglatribune",
      "jugantor",
    ].includes(key);

    return {
      key,
      name: s.name,
      categories: Object.keys(s.categories),
      requiresKey,
      keyConfigured: requiresKey ? keyConfigured : false,
      disabled: false, // nothing is permanently disabled now
      envKey,
      isNewsScraper, // UI uses this to disable checkbox in face mode
    };
  });
  return NextResponse.json(sources);
}
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## PART 3 — Fix Face Mode UI (app/page.tsx)

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

### 3A. Add isNewsScraper to SourceInfo type in hooks/useScraper.ts

```ts
export interface SourceInfo {
  key: string;
  name: string;
  categories: string[];
  requiresKey: boolean;
  keyConfigured: boolean;
  disabled: boolean;
  envKey: string | null;
  isNewsScraper: boolean; // ← add this
}
```

### 3B. Fix the sources checklist in app/page.tsx

Replace the source checklist label to:

- Disable news scrapers when face mode is ON
- Show a "face mode" tooltip on disabled news scrapers

```tsx
{
  sources.map((s) => {
    const isDisabledInFaceMode = faceMode && s.isNewsScraper;
    const isChecked = selectedSources.includes(s.key);

    return (
      <label
        key={s.key}
        className={`flex items-center gap-2 px-2 py-1.5 rounded-md
                  border-l-2 transition-all
                  ${
                    isChecked && !isDisabledInFaceMode
                      ? "border-[#006A4E] bg-[#21262d]"
                      : "border-transparent hover:bg-[#21262d]"
                  }
                  ${
                    s.disabled || isDisabledInFaceMode
                      ? "opacity-40 cursor-not-allowed"
                      : "cursor-pointer"
                  }`}
        title={
          isDisabledInFaceMode
            ? "Disabled in Face Mode — HTML scrapers cannot find face images"
            : ""
        }
      >
        <input
          type="checkbox"
          disabled={s.disabled || isDisabledInFaceMode}
          checked={isChecked && !isDisabledInFaceMode}
          onChange={(e) => {
            if (isDisabledInFaceMode) return;
            if (e.target.checked) {
              update({ selectedSources: [...selectedSources, s.key] });
            } else {
              update({
                selectedSources: selectedSources.filter((k) => k !== s.key),
              });
            }
          }}
          className="accent-[#006A4E]"
        />
        <span className="flex-1 text-sm">{s.name}</span>
        {s.disabled ? (
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#3d1a1a] text-[#f85149]">
            dead
          </span>
        ) : isDisabledInFaceMode ? (
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#1a1a2d] text-[#58a6ff]">
            html
          </span>
        ) : !s.requiresKey ? (
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#21262d] text-[#8b949e]">
            free
          </span>
        ) : s.keyConfigured ? (
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#0d2818] text-[#3fb950]">
            key ✓
          </span>
        ) : (
          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#2d1010] text-[#f85149]">
            no key
          </span>
        )}
      </label>
    );
  });
}
```

### 3C. Fix the Face Mode toggle onChange to select new scrapers too

```tsx
onChange={e => {
  const checked = e.target.checked;
  if (checked) {
    // Face mode: select all non-HTML scrapers that are available
    const faceSources = sources
      .filter(s =>
        !s.isNewsScraper &&     // skip HTML scrapers
        !s.disabled &&
        (!s.requiresKey || s.keyConfigured)
      )
      .map(s => s.key);
    update({ faceMode: true, selectedSources: faceSources });
  } else {
    // Normal mode: restore all free/configured sources
    const allSources = sources
      .filter(s => !s.disabled && (!s.requiresKey || s.keyConfigured))
      .map(s => s.key);
    update({ faceMode: false, selectedSources: allSources });
  }
}}
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## PART 4 — Update scrape route for new scrapers

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

In app/api/scrape/route.ts, update NEWS_SCRAPERS set:

```ts
const NEWS_SCRAPERS = new Set([
  "prothomalo",
  "dailystar",
  "bdnews24",
  "banglatribune",
  "jugantor",
]);
// bing, duckduckgo, google are NOT news scrapers — they work in face mode
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## PART 5 — Update Test endpoint

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

In app/api/test/route.ts, add new scrapers to test:

```ts
const testSources = ["wikimedia", "openverse", "bing", "duckduckgo", "google"];
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## BUILD & VERIFY

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1. pnpm build → 0 errors

2. pnpm dev → open http://localhost:3000

3. Click "🔍 Test Sources" → should show results for bing, duckduckgo, google

4. Enable Face-Only Mode:
   - News scrapers (prothomalo, dailystar etc.) → greyed out with "html" badge
   - API + direct scrapers auto-selected:
     wikimedia ✓, openverse ✓, bing ✓, duckduckgo ✓, google ✓
     pexels ✓, pixabay ✓, unsplash ✓ (if keys set)

5. Start Scraping with limit=100:
   - Should collect 500-800 images total across all sources
   - Log should show actual image counts per source

6. Expected output with all sources + limit 100:
   wikimedia: ~20-50 images
   openverse: ~50-100 images
   bing: ~100 images
   duckduckgo: ~50-100 images
   google: ~20-50 images (depends on what Google blocks)
   pexels: ~80 images (with key)
   pixabay: ~100 images (with key)
   unsplash: ~30 images (with key)

```

---

**Why Bing/DDG > Google for direct scraping:** Google aggressively returns empty responses or CAPTCHAs to automated requests. Bing embeds image data directly in HTML (`.iusc` elements with JSON) and has no CAPTCHA for reasonable request rates. DuckDuckGo uses Bing's backend but has a clean JSON API endpoint. Both return hundreds of images per query with proper User-Agent headers.
```
