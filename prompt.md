Now I have the full picture. There are **3 separate problems** here. Let me diagnose each one before writing the fix prompt.Good. I now have everything I need. Here are the **3 root causes**:

**① Google 403** — Your API key (`AIzaSy...`) is a Firebase auto-created key (visible in the GCP screenshot: "Android key (auto created by Firebase)", etc.). Firebase keys are restricted to Firebase services only — they **cannot** call Custom Search JSON API even when the API is enabled on the project. You need a new server key with no restrictions.

**② Infinite delay** — `.env` has `REQUEST_DELAY=150000000000000` (150 trillion ms). Should be `1500`.

**③ Missing scrapers** — Only Google is wired up; Wikimedia (free, no key), Pexels, and Unsplash are missing.

---

## Step 1 — Fix the API key (GCP, 2 minutes)

1. Go to → **https://console.cloud.google.com/apis/credentials?project=eloan-2c90c**
2. Click **CREATE CREDENTIALS → API key**
3. Click **Edit key → API restrictions → Restrict key → Custom Search API** ✓
4. Copy the new key → paste into `.env` as `GOOGLE_API_KEY=`
5. Also fix: `REQUEST_DELAY=1500` (remove the extra zeros)

---

## Step 2 — Claude Code fix prompt

Paste this into Claude Code inside your project root:

---

````
# BD Image Scraper — Full Fix & Feature Completion

## Context
TypeScript project at the current directory.  All scrapers are in `src/`.
Currently only `GoogleImagesScraper` is wired up.  The project is broken in
several ways described below.  Fix everything and add the missing scrapers.

---

## Problems to Fix

### 1. REQUEST_DELAY env guard (src/index.ts)
The env var REQUEST_DELAY may be garbage (e.g. "150000000000000").
When parsing `parseInt(options.delay)`, cap the result:
```ts
const delay = Math.min(parseInt(options.delay) || 1500, 10_000); // max 10 s
````

Apply the same cap everywhere REQUEST_DELAY / options.delay is used.

### 2. Google scraper — graceful 403 / quota handling (src/GoogleImagesScraper.ts)

Wrap the axios.get() in try/catch. If the error response has
`error.code === 403` or `status === 'PERMISSION_DENIED'`, throw a clear
message:

```
Google API key error (403): Your API key may be restricted.
Fix: create an unrestricted server key at
https://console.cloud.google.com/apis/credentials
and set GOOGLE_API_KEY in .env
```

If it's a 429 (quota exceeded), throw:

```
Google API quota exceeded (100 queries/day free limit reached).
Try: --source wikimedia  (free, no key needed)
```

### 3. Add `test` CLI command (src/index.ts)

Add a new command `test` (alias `t`) that quickly validates all
configured API keys before a long scrape run:

```
node dist/index.js test
```

It should:

- Try a single Google GCSE request (q="test", num=1) and print ✓ or ✗ + error
- If PEXELS_API_KEY is set, try GET https://api.pexels.com/v1/search?query=test&per_page=1
- If UNSPLASH_ACCESS_KEY is set, try GET https://api.unsplash.com/search/photos?query=test&per_page=1
- Always test Wikimedia Commons (no key needed):
  GET https://commons.wikimedia.org/w/api.php?action=query&format=json&gsrsearch=test&gsrnamespace=6&generator=search&gsrlimit=1&prop=imageinfo&iiprop=url&origin=*
- Print a summary table: Source | Status | Note

---

## New Scrapers to Add

### src/WikimediaScraper.ts (FREE — no API key)

Searches Wikimedia Commons (namespace 6 = File:) via:

```
GET https://commons.wikimedia.org/w/api.php
  ?action=query
  &generator=search
  &gsrsearch=<query>
  &gsrnamespace=6
  &gsrlimit=<n>
  &gsroffset=<offset>
  &prop=imageinfo
  &iiprop=url|dimensions|size
  &iiurlwidth=800
  &format=json
  &origin=*
```

Types:

```ts
interface WikiImageInfo {
  url: string;
  thumburl?: string;
  width: number;
  height: number;
  size: number;
}
interface WikiPage {
  title: string;
  imageinfo?: WikiImageInfo[];
}
interface WikiResponse {
  query?: { pages: Record<string, WikiPage> };
  continue?: { gsroffset?: number };
}
```

Category → search query map:

```ts
{
  people:      'bangladeshi people portrait',
  women:       'bangladeshi women',
  rural:       'rural Bangladesh village life',
  dhaka:       'Dhaka street people',
  festival:    'Bangladesh festival celebration',
  traditional: 'Bangladesh traditional dress',
  workers:     'Bangladesh workers',
  children:    'children Bangladesh',
}
```

Filtering rules (skip if):

- `info.width < 300`
- `info.size < 10_000` (10 KB)
- URL does not match `/\.(jpe?g|png)$/i`

Pagination: track `gsroffset`, advance until `res.data.continue` is absent
or `images.length >= limit`.

### src/PexelsScraper.ts (free key at https://www.pexels.com/api/)

```
GET https://api.pexels.com/v1/search
  ?query=<query>&per_page=<n>&page=<page>
Authorization: <PEXELS_API_KEY>
```

Types:

```ts
interface PexelsSrc {
  original: string;
  large2x: string;
  large: string;
  medium: string;
  small: string;
}
interface PexelsPhoto {
  id: number;
  url: string;
  photographer: string;
  alt: string;
  src: PexelsSrc;
}
interface PexelsResponse {
  photos: PexelsPhoto[];
  total_results: number;
  next_page?: string;
}
```

- Use `photo.src.large` as the image URL
- Use `photo.url` as `pageUrl`
- Throw clear error if `PEXELS_API_KEY` is missing
- per_page max is 80; paginate if limit > 80

Category → query map:

```ts
{
  people: 'bangladeshi people', women: 'bangladeshi women',
  men: 'bangladeshi men', rural: 'bangladesh village',
  dhaka: 'dhaka bangladesh', festival: 'bangladesh festival',
  traditional: 'bangladesh traditional', workers: 'bangladesh workers',
}
```

### src/UnsplashScraper.ts (free key at https://unsplash.com/developers)

```
GET https://api.unsplash.com/search/photos
  ?query=<query>&per_page=<n>&page=<page>&orientation=squarish
Authorization: Client-ID <UNSPLASH_ACCESS_KEY>
Accept-Version: v1
```

Types:

```ts
interface UnsplashUrls {
  raw: string;
  full: string;
  regular: string;
  small: string;
  thumb: string;
}
interface UnsplashPhoto {
  id: string;
  description: string | null;
  alt_description: string | null;
  urls: UnsplashUrls;
  links: { html: string };
  user: { name: string };
}
interface UnsplashSearchResponse {
  results: UnsplashPhoto[];
  total: number;
  total_pages: number;
}
```

- Use `photo.urls.regular` (1080px) as the image URL
- Use `photo.links.html` as `pageUrl`
- Throw clear error if `UNSPLASH_ACCESS_KEY` is missing
- per_page max is 30

Category → query map:

```ts
{
  people: 'bangladeshi people', women: 'bangladeshi women',
  dhaka: 'dhaka bangladesh', rural: 'bangladesh rural',
  portrait: 'bangladesh portrait', festival: 'bangladesh festival',
  street: 'bangladesh street life',
}
```

---

## Wire Up New Scrapers (src/index.ts)

Add to imports:

```ts
import { WikimediaScraper } from "./WikimediaScraper";
import { PexelsScraper } from "./PexelsScraper";
import { UnsplashScraper } from "./UnsplashScraper";
```

Add to scraperRegistry:

```ts
wikimedia: WikimediaScraper,   // free, no key
pexels:    PexelsScraper,      // requires PEXELS_API_KEY
unsplash:  UnsplashScraper,    // requires UNSPLASH_ACCESS_KEY
```

---

## Update .env.example

Add after the existing GOOGLE\_\* lines:

```env
# Pexels — free key: https://www.pexels.com/api/
PEXELS_API_KEY=your_pexels_key_here

# Unsplash — free key: https://unsplash.com/developers
UNSPLASH_ACCESS_KEY=your_unsplash_key_here
```

---

## Build & Test

After all changes:

1. Run `npm run build` — must compile with 0 errors
2. Run `node dist/index.js list` — should show 9 sources
3. Run `node dist/index.js test` — print API status table
4. Run `node dist/index.js scrape -s wikimedia -c people -l 10 --verbose`
   (Wikimedia is free — no key needed, should work immediately)

```

---

**Quick note on the CSE ID** — `a749e92d847d541eb` looks like the new-format Programmable Search Engine ID (they dropped the colon format in 2023). That part is correct. The only thing broken is the Firebase-restricted key.

Once you create the new unrestricted key and paste it in `.env`, the Google scraper will work. In the meantime `wikimedia` works immediately with zero config — test with that first to confirm the rest of the code is working.
```
