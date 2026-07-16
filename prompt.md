## 1st task

## Method 1 — Google Drive (simplest)

**On your machine — zip and upload:**

```bash
# 1. Zip the faces folder
cd dataset
zip -r bangladeshi_faces.zip faces/ metadata.jsonl stats.json

# 2. Upload to Google Drive (drag-drop in browser)
# OR use this one-liner with rclone if you have it:
rclone copy bangladeshi_faces.zip gdrive:ML-Datasets/
```

**In Google Colab:**

```python
# Mount Google Drive
from google.colab import drive
drive.mount('/content/drive')

# Unzip dataset
import zipfile, os

zip_path = '/content/drive/MyDrive/ML-Datasets/bangladeshi_faces.zip'
extract_to = '/content/dataset'

with zipfile.ZipFile(zip_path, 'r') as z:
    z.extractall(extract_to)

# Check
faces = os.listdir('/content/dataset/faces')
print(f"Total face images: {len(faces)}")
```

---

## Method 2 — HuggingFace Hub (best for ML, versioned, reusable)

**On your machine:**

```bash
pip install huggingface_hub

# Login (one time)
huggingface-cli login

# Upload entire dataset folder
python -c "
from huggingface_hub import HfApi
api = HfApi()
api.create_repo('your-username/bd-face-dataset', repo_type='dataset', private=True)
api.upload_folder(
    folder_path='./dataset',
    repo_id='your-username/bd-face-dataset',
    repo_type='dataset'
)
print('Uploaded!')
"
```

**In Google Colab:**

```python
# Install
!pip install huggingface_hub -q

from huggingface_hub import snapshot_download

# Download dataset
dataset_path = snapshot_download(
    repo_id='your-username/bd-face-dataset',
    repo_type='dataset',
    local_dir='/content/dataset'
)

import os
faces = os.listdir('/content/dataset/faces')
print(f"Total face images: {len(faces)}")
```

---

## Method 3 — Upload directly to Colab session (small datasets only)

```python
from google.colab import files
uploaded = files.upload()  # opens file picker — select your zip
```

---

## Full Colab training notebook (after loading dataset)

Once images are loaded, use this in Colab to fine-tune InsightFace:

```python
# ── Setup ──────────────────────────────────────────────────────────
!pip install insightface onnxruntime-gpu opencv-python -q

import os, cv2, json
import numpy as np
from pathlib import Path

FACES_DIR = Path('/content/dataset/faces')
META_FILE = Path('/content/dataset/metadata.jsonl')

# ── Load metadata ──────────────────────────────────────────────────
metadata = []
with open(META_FILE) as f:
    for line in f:
        metadata.append(json.loads(line))

print(f"Total faces in dataset: {len(metadata)}")
print(f"Sample entry: {metadata[0]}")

# ── Verify images ──────────────────────────────────────────────────
def verify_dataset(faces_dir):
    files = list(faces_dir.glob('*.jpg'))
    valid, corrupt = 0, 0
    sizes = []

    for f in files[:20]:  # check first 20
        img = cv2.imread(str(f))
        if img is None:
            corrupt += 1
        else:
            valid += 1
            sizes.append(img.shape[:2])

    print(f"Checked 20 images: {valid} valid, {corrupt} corrupt")
    print(f"Image sizes: {set(sizes)}")  # should all be (112, 112)
    return len(files)

total = verify_dataset(FACES_DIR)
print(f"Total files: {total}")

# ── Visualise samples ──────────────────────────────────────────────
import matplotlib.pyplot as plt

sample_files = list(FACES_DIR.glob('*.jpg'))[:20]
fig, axes = plt.subplots(4, 5, figsize=(15, 12))
fig.suptitle('🇧🇩 Bangladeshi Face Dataset — Sample', fontsize=16)

for ax, fpath in zip(axes.flat, sample_files):
    img = cv2.imread(str(fpath))
    img_rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    ax.imshow(img_rgb)
    ax.set_title(fpath.stem[:15], fontsize=7)
    ax.axis('off')

plt.tight_layout()
plt.savefig('dataset_samples.png', dpi=150)
plt.show()
print("Sample grid saved → dataset_samples.png")

# ── Dataset stats ──────────────────────────────────────────────────
confidences = [m['confidence'] for m in metadata]
sharpness   = [m['sharpness']  for m in metadata]
face_sizes  = [m['face_size'][0] for m in metadata]

print(f"\n── Dataset Statistics ──")
print(f"Total faces      : {len(metadata)}")
print(f"Avg confidence   : {np.mean(confidences):.3f}")
print(f"Avg sharpness    : {np.mean(sharpness):.1f}")
print(f"Avg source face  : {np.mean(face_sizes):.0f}px")
print(f"Min source face  : {min(face_sizes):.0f}px")

# Plot distributions
fig, axes = plt.subplots(1, 3, figsize=(15, 4))
axes[0].hist(confidences, bins=20, color='#006A4E')
axes[0].set_title('Detection Confidence')
axes[1].hist(sharpness,   bins=20, color='#006A4E')
axes[1].set_title('Sharpness Score')
axes[2].hist(face_sizes,  bins=20, color='#006A4E')
axes[2].set_title('Source Face Size (px)')
plt.tight_layout()
plt.show()
```

---

## Add upload script to your project

Add `scripts/upload_dataset.py`:

```python
#!/usr/bin/env python3
"""Upload dataset to Google Drive or HuggingFace Hub."""

import argparse, subprocess, zipfile
from pathlib import Path

def upload_drive(dataset_dir: Path):
    zip_path = dataset_dir.parent / 'bangladeshi_faces.zip'
    print(f"Zipping {dataset_dir} → {zip_path}")
    with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as z:
        for f in dataset_dir.rglob('*'):
            z.write(f, f.relative_to(dataset_dir.parent))
    print(f"Done: {zip_path.stat().st_size / 1_048_576:.1f} MB")
    print(f"\nUpload manually to Google Drive, or run:")
    print(f"  rclone copy {zip_path} gdrive:ML-Datasets/")

def upload_hf(dataset_dir: Path, repo_id: str):
    from huggingface_hub import HfApi
    api = HfApi()
    print(f"Uploading to HuggingFace: {repo_id}")
    api.create_repo(repo_id, repo_type='dataset',
                    private=True, exist_ok=True)
    api.upload_folder(
        folder_path=str(dataset_dir),
        repo_id=repo_id,
        repo_type='dataset',
    )
    print(f"✓ Done → https://huggingface.co/datasets/{repo_id}")

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--method', choices=['drive', 'hf'], default='drive')
    parser.add_argument('--dataset', default='./dataset')
    parser.add_argument('--repo',    default='your-username/bd-face-dataset')
    args = parser.parse_args()

    d = Path(args.dataset)
    if args.method == 'hf':
        upload_hf(d, args.repo)
    else:
        upload_drive(d)
```

**Add to package.json:**

```json
"upload:drive": "python scripts/upload_dataset.py --method drive",
"upload:hf":    "python scripts/upload_dataset.py --method hf --repo your-username/bd-face-dataset"
```

---

**Recommended workflow:**

```bash
# 1. Build dataset locally
npm run dataset:full          # download + extract faces

# 2. Upload to Drive
npm run upload:drive          # creates zip

# 3. Open Colab, mount Drive, run the notebook above
```

HuggingFace is better long-term since you can version it, keep it private, and load it in one line from any Colab session without re-uploading.

The core bug is that all scrapers only fetch **one page** and stop, even if `limit=100`. Here's the fix prompt:

---

````
# BD Image Scraper — Fix Pagination for All Scrapers

## Problem
All scrapers stop after the first page regardless of --limit.
A limit of 100 should keep fetching page 2, 3, 4... until
images.length >= limit or no more results exist.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
## FIX 1 — src/OpenverseScraper.ts
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Replace getImageUrls() with this correct pagination loop:

```ts
async getImageUrls({ category, limit }: ScrapeOptions): Promise<ImageRecord[]> {
  const query   = this._categories[category] ?? this._categories['people']!;
  const images: ImageRecord[] = [];
  const seen    = new Set<string>();
  let   page    = 1;
  let   hasMore = true;

  while (images.length < limit && hasMore) {
    const pageSize = Math.min(50, limit - images.length); // Openverse max=50

    const res = await axios.get<OpenverseResponse>(
      'https://api.openverse.org/v1/images/',
      {
        params: { q: query, page_size: pageSize, page, license_type: 'all', mature: 'false' },
        headers: { 'User-Agent': 'BDImageScraper/1.0' },
        timeout: 15_000,
      },
    );

    const results = res.data.results ?? [];
    console.log(`    [Openverse] page ${page} → ${results.length} results`);

    if (results.length === 0) break;

    for (const img of results) {
      if (images.length >= limit) break;
      if (!img.url || seen.has(img.url)) continue;
      if (img.width && img.width < 200)  continue;

      seen.add(img.url);
      images.push({
        url:       img.url,
        alt:       img.title || query,
        title:     img.title || query,
        source:    this.name,
        category,
        pageUrl:   img.foreign_landing_url || img.url,
        scrapedAt: new Date().toISOString(),
      });
    }

    hasMore = !!res.data.next && results.length === pageSize;
    page++;
    if (hasMore && images.length < limit) await sleep(500);
  }

  console.log(`    [Openverse] total collected: ${images.length}`);
  return images;
}
````

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## FIX 2 — src/PixabayScraper.ts

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Replace getImageUrls() with this correct pagination loop:

```ts
async getImageUrls({ category, limit }: ScrapeOptions): Promise<ImageRecord[]> {
  const apiKey = process.env['PIXABAY_API_KEY'];
  if (!apiKey) throw new Error(
    'Pixabay requires PIXABAY_API_KEY in .env\n→ Free: https://pixabay.com/api/docs/'
  );

  const query   = this._categories[category] ?? this._categories['people']!;
  const images: ImageRecord[] = [];
  const seen    = new Set<string>();
  let   page    = 1;

  while (images.length < limit) {
    const perPage = Math.min(200, Math.max(3, limit - images.length)); // Pixabay max=200, min=3

    const res = await axios.get<PixabayResponse>('https://pixabay.com/api/', {
      params: {
        key:        apiKey,
        q:          query,
        image_type: 'photo',
        per_page:   perPage,
        page,
        safesearch: 'true',
        lang:       'en',
      },
      timeout: 15_000,
    });

    const hits = res.data.hits ?? [];
    console.log(`    [Pixabay] page ${page} → ${hits.length} results (total available: ${res.data.totalHits})`);

    if (hits.length === 0) break;

    for (const hit of hits) {
      if (images.length >= limit) break;
      const url = hit.largeImageURL || hit.webformatURL;
      if (!url || seen.has(url)) continue;

      seen.add(url);
      images.push({
        url,
        alt:       hit.tags,
        title:     hit.tags,
        source:    this.name,
        category,
        pageUrl:   hit.pageURL,
        scrapedAt: new Date().toISOString(),
      });
    }

    // Stop if: got all we need, or no more pages exist
    const fetched = page * perPage;
    if (images.length >= limit || fetched >= res.data.totalHits || hits.length < perPage) break;

    page++;
    await sleep(400);
  }

  console.log(`    [Pixabay] total collected: ${images.length}`);
  return images;
}
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## FIX 3 — src/WikimediaScraper.ts

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Replace getImageUrls() with this correct gsroffset pagination:

```ts
async getImageUrls({ category, limit }: ScrapeOptions): Promise<ImageRecord[]> {
  const query   = this._categories[category] ?? this._categories['people']!;
  const images: ImageRecord[] = [];
  const seen    = new Set<string>();
  let   gsroffset = 0;
  let   page    = 1;

  while (images.length < limit) {
    const batchSize = Math.min(20, limit - images.length + 5); // fetch a few extra for filtering

    const res = await axios.get<WikiResponse>(
      'https://commons.wikimedia.org/w/api.php',
      {
        params: {
          action:       'query',
          generator:    'search',
          gsrsearch:    query,
          gsrnamespace: 6,
          gsrlimit:     batchSize,
          gsroffset:    gsroffset,
          prop:         'imageinfo',
          iiprop:       'url|dimensions|size',
          iiurlwidth:   800,
          format:       'json',
          origin:       '*',
        },
        timeout: 15_000,
      },
    );

    const pages = res.data.query?.pages;
    const pageValues = pages ? Object.values(pages) : [];
    console.log(`    [Wikimedia] page ${page} (offset ${gsroffset}) → ${pageValues.length} results`);

    if (pageValues.length === 0) break;

    for (const wikiPage of pageValues) {
      if (images.length >= limit) break;
      const info = wikiPage.imageinfo?.[0];
      if (!info?.url) continue;

      // Quality filters
      if (info.width  < 300)    continue;
      if (info.size   < 10_000) continue;
      if (!/\.(jpe?g|png)$/i.test(info.url)) continue;
      if (seen.has(info.url))   continue;

      seen.add(info.url);
      images.push({
        url:       info.url,
        alt:       wikiPage.title.replace('File:', ''),
        title:     wikiPage.title.replace('File:', ''),
        source:    this.name,
        category,
        pageUrl:   `https://commons.wikimedia.org/wiki/${encodeURIComponent(wikiPage.title)}`,
        scrapedAt: new Date().toISOString(),
      });
    }

    // Check if more pages available
    const nextOffset = res.data.continue?.gsroffset;
    if (nextOffset === undefined || images.length >= limit) break;

    gsroffset = nextOffset;
    page++;
    await sleep(600);
  }

  console.log(`    [Wikimedia] total collected: ${images.length}`);
  return images;
}
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## FIX 4 — News scrapers (ProthomAlo, DailyStar, BDNews24, BanglaTribune, Jugantor)

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

News sites have more images on page 2, 3, etc.
Add a page loop to each news scraper using URL-based pagination.

For EACH of these 5 scrapers, replace the getImageUrls() with a paginated version.
The pattern is the same for all 5 — only the `nextPageUrl()` helper differs.

### Add this shared helper to BaseScraper.ts

Inside the BaseScraper class, add:

```ts
/**
 * Build the URL for page N of a category listing.
 * Override in subclasses that use a different pagination scheme.
 * Returns null if the site does not support URL-based pagination.
 */
protected buildPageUrl(catPath: string, page: number): string | null {
  if (page === 1) return `${this.baseUrl}${catPath}`;
  return `${this.baseUrl}${catPath}?page=${page}`; // default pattern
}
```

### ProthomAloScraper — override buildPageUrl

Add inside the class (Prothom Alo uses a different pattern):

```ts
protected buildPageUrl(catPath: string, page: number): string | null {
  if (page === 1) return `${this.baseUrl}${catPath}`;
  return `${this.baseUrl}${catPath}?from=${(page - 1) * 20}`;
}
```

### DailyStarScraper — uses ?page=N (default pattern, no override needed)

### BDNews24Scraper — override buildPageUrl

```ts
protected buildPageUrl(catPath: string, page: number): string | null {
  if (page === 1) return `${this.baseUrl}${catPath}`;
  return `${this.baseUrl}${catPath}/page/${page}`;
}
```

### BanglaTribuneScraper — uses ?page=N (default pattern)

### JugantorScraper — override buildPageUrl

```ts
protected buildPageUrl(catPath: string, page: number): string | null {
  if (page === 1) return `${this.baseUrl}${catPath}`;
  return `${this.baseUrl}${catPath}/page/${page}`;
}
```

### Update getImageUrls() in ALL 5 news scrapers

Add an outer page loop. Example for ProthomAloScraper (apply same pattern to all 5):

```ts
async getImageUrls({ category, limit }: ScrapeOptions): Promise<ImageRecord[]> {
  const catPath = this._categories[category] ?? this._categories['bangladesh']!;
  const images: ImageRecord[] = [];
  const seen   = new Set<string>();
  let   page   = 1;
  const MAX_PAGES = 10; // safety cap — don't loop forever

  while (images.length < limit && page <= MAX_PAGES) {
    const pageUrl = this.buildPageUrl(catPath, page);
    if (!pageUrl) break;

    console.log(`    [${this.name}] fetching page ${page}: ${pageUrl}`);

    let $: ReturnType<typeof import('cheerio').load>;
    try {
      $ = await this.fetchPage(pageUrl);
    } catch (err) {
      console.log(`    [${this.name}] page ${page} failed, stopping`);
      break;
    }

    const beforeCount = images.length;

    // --- existing selector loop (keep all existing selectors and logic) ---
    const selectors = [
      'figure img', 'picture img',
      'img[src*="prothomalo"]', 'img[data-src*="prothomalo"]',
      'img[src*="assets."]',   'img[data-src*="assets."]',
      'article img', '.card img',
    ];

    outer:
    for (const sel of selectors) {
      const $imgs = $(sel);
      for (let i = 0; i < $imgs.length; i++) {
        if (images.length >= limit) break outer;
        const $el = $imgs.eq(i);

        const candidates = [
          $el.attr('src'), $el.attr('data-src'),
          $el.attr('data-lazy-src'), $el.attr('data-original'),
        ];

        for (const raw of candidates) {
          const url = this.resolveUrl(raw);
          if (!this.isValidImageUrl(url) || seen.has(url)) continue;

          const highRes = url
            .replace(/[?&]w=\d+(&|$)/, '$1')
            .replace(/,w_\d+/, ',w_1024')
            .replace(/fit_cover/, 'fit_max');

          seen.add(url);
          images.push({
            url:       highRes,
            alt:       $el.attr('alt') ?? '',
            title:     $el.closest('article,.card,li').find('h2,h3,h4').first().text().trim(),
            source:    this.name,
            category,
            pageUrl,
            scrapedAt: new Date().toISOString(),
          });
          break;
        }
      }
    }
    // --- end existing selector loop ---

    const newThisPage = images.length - beforeCount;
    console.log(`    [${this.name}] page ${page} → ${newThisPage} new images (total: ${images.length}/${limit})`);

    // Stop paginating if: reached limit, or page was empty (site has no page N)
    if (images.length >= limit || newThisPage === 0) break;

    page++;
    await sleep(this.delay); // respect site delay between pages
  }

  return images;
}
```

Apply the same outer page-loop pattern to DailyStar, BDNews24,
BanglaTribune, and Jugantor — keeping THEIR existing selectors intact,
only wrapping them in the while(page <= MAX_PAGES) loop.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## FIX 5 — src/index.ts — fix delay cap

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Where delay is parsed from options, cap it properly:

```ts
const delay = Math.min(Math.max(parseInt(options.delay) || 1500, 200), 10_000);
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## FIX 6 — src/DatasetBuilder.ts or dataset command

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

In the dataset command loop, log per-source progress clearly:

```ts
console.log(
  chalk.cyan(
    `\n[${i + 1}/${sourceKeys.length}] ${scraper.name} | ${category} | limit=${limit}`,
  ),
);
const imgs = await scraper.getImageUrls({ category, limit });
console.log(chalk.green(`  ✓ collected ${imgs.length} / ${limit} images`));
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## BUILD & TEST

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1. npm run build → 0 errors

2. Test API scrapers (should paginate until 100):
   node dist/index.js scrape -s openverse -c people -l 100 --verbose
   node dist/index.js scrape -s pixabay -c face -l 100 --verbose
   node dist/index.js scrape -s wikimedia -c people -l 100 --verbose

   Expected logs:
   [Openverse] page 1 → 50 results
   [Openverse] page 2 → 50 results
   [Openverse] total collected: 100

3. Test news scrapers (should try page 2, 3):
   node dist/index.js scrape -s prothomalo -c sports -l 60 --verbose

   Expected logs:
   [Prothom Alo] fetching page 1: https://...
   [Prothom Alo] page 1 → 28 new images (total: 28/60)
   [Prothom Alo] fetching page 2: https://...?from=20
   [Prothom Alo] page 2 → 25 new images (total: 53/60)
   [Prothom Alo] fetching page 3: ...

```

---

**Why it was broken:** The old code had `if (results.length < pageSize) break` at the wrong place — it was inside the inner `for` loop so it broke after the first batch even when more pages existed. The fix moves loop control to the `while` condition and only breaks when `images.length >= limit` or the API signals no more results.
```

## 2nd task

The UI shows IDLE but server has `running=true` — it's a state sync bug. The SSE `connected` event isn't restoring the running state to the UI properly. Here's the fix prompt:

---

````
# BD Image Scraper UI — Fix Running State Sync + Status Display

## Problems to fix
1. Server has job.running=true but UI shows IDLE → state not restored on SSE connect
2. "A scrape job is already running" alert instead of showing running UI
3. Status badge not reactive to running state
4. No visible Stop/Cancel button when job is running
5. Stats cards showing 0 when job is actually in progress
6. Add /api/reset endpoint for emergency state reset

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
## FIX 1 — src/server.ts — add GET /api/reset
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Add this route (after DELETE /api/scrape):

```ts
app.post('/api/reset', (_req, res) => {
  job.running   = false;
  job.cancelled = true;
  job.currentSource = null;
  broadcast({ type: 'reset' });
  res.json({ reset: true });
});
````

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## FIX 2 — ui/index.html — Alpine.js data fixes

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

### 2A. Fix connectSSE() — restore ALL state on connect

Replace the `connected` event handler block with:

```js
if (ev.type === "connected") {
  const s = ev.state;
  // Restore every piece of state from server
  this.running = s.running ?? false;
  this.stats = s.stats ?? { downloaded: 0, failed: 0, skipped: 0, total: 0 };
  this.currentSource = s.currentSource ?? "";
  this.liveImages = (s.images ?? []).slice(-100);
  this.log = (s.log ?? []).slice(-30);
  this.startedAt = s.startedAt ?? null;

  // If server says running, calculate progress from existing stats
  if (s.running && s.stats?.total > 0) {
    this.progressPct = Math.min(
      99,
      Math.round(
        (s.stats.total / (this.expectedTotal || s.stats.total + 10)) * 100,
      ),
    );
  }

  // Sync start button state
  this.btnStartLabel = s.running ? "⏳ Running..." : "▶ Start Scraping";
}
```

### 2B. Add these properties to the app() data object

```js
startedAt:      null,
btnStartLabel:  '▶ Start Scraping',
```

### 2C. Fix startScrape() — handle 409 gracefully, no alert()

Replace the current startScrape() with:

```js
async startScrape() {
  if (!this.selectedSources.length) {
    this.showToast('Select at least one source', 'warn');
    return;
  }
  if (this.running) {
    this.showToast('Already running — use Stop to cancel', 'warn');
    return;
  }

  this.liveImages     = [];
  this.log            = [];
  this.stats          = { downloaded:0, failed:0, skipped:0, total:0 };
  this.progressPct    = 0;
  this.expectedTotal  = this.selectedSources.length * parseInt(this.limit);
  this.btnStartLabel  = '⏳ Running...';

  const res = await fetch('/api/scrape', {
    method:  'POST',
    headers: { 'Content-Type': 'application/json' },
    body:    JSON.stringify({
      sources:   this.selectedSources,
      category:  this.category,
      limit:     parseInt(this.limit),
      outputDir: this.outputDir,
    }),
  });

  if (res.status === 409) {
    this.showToast('Server says job is running. Click Stop to reset.', 'error');
    // Force-sync with server state
    const status = await (await fetch('/api/status')).json();
    this.running       = status.running;
    this.stats         = status.stats;
    this.currentSource = status.currentSource;
    return;
  }

  if (!res.ok) {
    const err = await res.json();
    this.showToast(err.error || 'Failed to start', 'error');
    this.btnStartLabel = '▶ Start Scraping';
    return;
  }

  this.running = true;
},
```

### 2D. Fix stopScrape() — also resets stuck state

```js
async stopScrape() {
  await fetch('/api/scrape', { method: 'DELETE' });
  await fetch('/api/reset',  { method: 'POST' });  // force server reset
  this.running       = false;
  this.currentSource = '';
  this.btnStartLabel = '▶ Start Scraping';
  this.showToast('Stopped', 'warn');
},
```

### 2E. Add showToast() helper

```js
toasts: [],
showToast(message, level = 'info') {
  const id = Date.now();
  this.toasts.push({ id, message, level });
  setTimeout(() => {
    this.toasts = this.toasts.filter(t => t.id !== id);
  }, 4000);
},
```

### 2F. Fix SSE complete/cancelled handlers

```js
if (ev.type === "complete") {
  this.running = false;
  this.currentSource = "";
  this.progressPct = 100;
  this.btnStartLabel = "▶ Start Scraping";
  this.showToast(
    `Done! ↓${ev.stats.downloaded} ✗${ev.stats.failed} ⊘${ev.stats.skipped}`,
    "success",
  );
}
if (ev.type === "cancelled" || ev.type === "reset") {
  this.running = false;
  this.currentSource = "";
  this.btnStartLabel = "▶ Start Scraping";
}
if (ev.type === "start") {
  this.running = true;
  this.liveImages = [];
  this.progressPct = 0;
  this.expectedTotal = (ev.sources?.length ?? 1) * (ev.limit ?? 30);
  this.btnStartLabel = "⏳ Running...";
}
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## FIX 3 — ui/index.html — HTML template fixes

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

### 3A. Fix the navbar status badge

Replace the static status badge with reactive Alpine binding:

```html
<nav ...>
  <span style="font-size:20px">🇧🇩</span>
  <strong style="font-size:16px">BD Image Scraper</strong>

  <!-- Status badge — reactive -->
  <span
    :style="`background:${running ? '#006A4E' : '#21262d'};
             color:${running ? '#fff' : '#8b949e'};
             padding:4px 12px; border-radius:20px; font-size:12px;
             font-weight:600; display:flex; align-items:center; gap:6px;`"
  >
    <!-- Animated dot when running -->
    <span
      :style="`width:8px;height:8px;border-radius:50%;
               background:${running ? '#00ff88' : '#555'};
               ${running ? 'animation:pulse 1s infinite' : ''}`"
    >
    </span>
    <span x-text="running ? 'RUNNING' : 'IDLE'"></span>
  </span>

  <!-- Current source indicator -->
  <span
    x-show="running && currentSource"
    x-text="`⟳ ${currentSource}`"
    style="color:#00c896; font-size:12px; margin-left:8px"
  >
  </span>

  <!-- Total downloaded count always visible -->
  <span
    x-show="stats.downloaded > 0"
    style="margin-left:auto; color:#3fb950; font-size:13px"
    x-text="`↓ ${stats.downloaded} downloaded`"
  >
  </span>
</nav>
```

### 3B. Fix Start / Stop buttons

Replace the button section in the sidebar with:

```html
<!-- Start button — disabled while running -->
<button
  class="btn-start"
  @click="startScrape()"
  :disabled="running"
  :style="running ? 'opacity:0.5;cursor:not-allowed' : ''"
  x-text="btnStartLabel"
></button>

<!-- Stop button — only shown while running -->
<button
  class="btn-stop"
  x-show="running"
  @click="stopScrape()"
  style="margin-top:8px"
>
  ■ Stop & Reset
</button>

<!-- Emergency reset — shown when UI thinks idle but server disagrees -->
<button
  x-show="!running"
  @click="async () => {
    await fetch('/api/reset', { method:'POST' });
    const s = await (await fetch('/api/status')).json();
    running = s.running;
    stats   = s.stats;
    showToast('State synced from server', 'info');
  }"
  style="margin-top:8px; width:100%; padding:8px;
         background:transparent; border:1px solid #30363d;
         color:#8b949e; border-radius:6px; cursor:pointer; font-size:12px"
>
  ↺ Sync Status
</button>
```

### 3C. Add toast container (put just before </body>)

```html
<!-- Toast notifications -->
<div
  style="position:fixed; bottom:20px; right:20px;
            display:flex; flex-direction:column; gap:8px; z-index:999"
>
  <template x-for="toast in toasts" :key="toast.id">
    <div
      x-transition:enter="transition ease-out duration-300"
      x-transition:enter-start="opacity-0 transform translate-y-2"
      x-transition:enter-end="opacity-100 transform translate-y-0"
      :style="`background:var(--surface2); border:1px solid var(--border);
               border-left:3px solid ${
                 toast.level==='success' ? 'var(--success)' :
                 toast.level==='error'   ? 'var(--error)'   :
                 toast.level==='warn'    ? 'var(--warn)'    :
                                          'var(--info)'
               };
               padding:10px 16px; border-radius:8px;
               color:var(--text); font-size:13px;
               box-shadow:0 4px 12px rgba(0,0,0,0.4);
               min-width:200px; max-width:350px`"
      x-text="toast.message"
    ></div>
  </template>
</div>
```

### 3D. Add pulse animation to <style> block

```css
@keyframes pulse {
  0%,
  100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.4;
    transform: scale(0.8);
  }
}
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## BUILD & TEST

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1. npm run build → 0 errors
2. node dist/server.js
3. Open http://localhost:4000
4. Verify:
   - Status badge shows green pulsing dot + RUNNING when job starts
   - Stop button appears immediately on Start click
   - Refreshing the page restores running state from server
   - "Sync Status" button resets stuck state
   - No more alert() dialogs — toasts replace them
   - Stats update live as downloads happen

```

```

## 3rd task

````
# BD Image Scraper UI — Image Preview Lightbox for Gallery

## Add to ui/index.html

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
## PART 1 — Alpine.js data additions
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Add these properties to the app() data object:

```js
// Lightbox state
preview:        null,   // currently previewing image object
previewIndex:   -1,     // index in current image list
previewList:    [],     // reference to gallery or liveImages array
````

Add these methods:

```js
openPreview(img, index, list) {
  this.preview      = img;
  this.previewIndex = index;
  this.previewList  = list;
  document.body.style.overflow = 'hidden'; // prevent background scroll
},

closePreview() {
  this.preview      = null;
  this.previewIndex = -1;
  document.body.style.overflow = '';
},

previewNext() {
  if (this.previewIndex < this.previewList.length - 1) {
    this.previewIndex++;
    this.preview = this.previewList[this.previewIndex];
  }
},

prevPreview() {
  if (this.previewIndex > 0) {
    this.previewIndex--;
    this.preview = this.previewList[this.previewIndex];
  }
},

downloadPreview() {
  if (!this.preview) return;
  const a    = document.createElement('a');
  a.href     = this.preview.localPath || this.preview.webPath || this.preview.url;
  a.download = this.preview.filename || this.preview.title || 'image.jpg';
  a.click();
},

formatBytes(bytes) {
  if (!bytes) return '';
  if (bytes < 1024)       return bytes + ' B';
  if (bytes < 1048576)    return (bytes / 1024).toFixed(1)    + ' KB';
  return                         (bytes / 1048576).toFixed(1) + ' MB';
},
```

Add keyboard listener inside init():

```js
document.addEventListener("keydown", (e) => {
  if (!this.preview) return;
  if (e.key === "Escape") this.closePreview();
  if (e.key === "ArrowRight") this.previewNext();
  if (e.key === "ArrowLeft") this.prevPreview();
});
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## PART 2 — Update image cards in BOTH gallery and live grid

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

### Gallery tab image card — replace current card template with:

```html
<template x-for="(img, index) in galleryImages" :key="img.webPath">
  <div class="img-card" @click="openPreview(img, index, galleryImages)">
    <div class="img-thumb-wrap">
      <img
        :src="img.webPath"
        loading="lazy"
        @error="$el.src='data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22160%22 height=%22140%22><rect fill=%22%2321262d%22 width=%22160%22 height=%22140%22/><text x=%2250%25%22 y=%2250%25%22 fill=%22%238b949e%22 text-anchor=%22middle%22 dy=%22.3em%22>No preview</text></svg>'"
        alt=""
      />
      <!-- Hover overlay -->
      <div class="img-hover-overlay">
        <span>🔍 Preview</span>
      </div>
    </div>
    <div class="img-meta">
      <span class="badge source" x-text="img.source"></span>
      <span class="badge category" x-text="img.category"></span>
      <p class="img-title" x-text="img.filename"></p>
    </div>
  </div>
</template>
```

### Live scrape image card — replace current card template with:

```html
<template x-for="(img, index) in liveImages" :key="img.url">
  <div class="img-card" @click="openPreview(img, index, liveImages)">
    <div class="img-thumb-wrap">
      <img
        :src="img.localPath || img.url"
        loading="lazy"
        @error="$el.src='data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22160%22 height=%22140%22><rect fill=%22%2321262d%22 width=%22160%22 height=%22140%22/><text x=%2250%25%22 y=%2250%25%22 fill=%22%238b949e%22 text-anchor=%22middle%22 dy=%22.3em%22>No preview</text></svg>'"
        alt=""
      />
      <div class="img-hover-overlay">
        <span>🔍 Preview</span>
      </div>
    </div>
    <div class="img-meta">
      <span class="badge source" x-text="img.source"></span>
      <span class="badge category" x-text="img.category"></span>
      <p class="img-title" x-text="img.title || img.alt || ''"></p>
    </div>
  </div>
</template>
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## PART 3 — Lightbox modal HTML

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Add this block just before </body>:

```html
<!-- ── LIGHTBOX MODAL ─────────────────────────────────────── -->
<div
  x-show="preview !== null"
  x-transition:enter="transition ease-out duration-200"
  x-transition:enter-start="opacity-0"
  x-transition:enter-end="opacity-100"
  x-transition:leave="transition ease-in duration-150"
  x-transition:leave-start="opacity-100"
  x-transition:leave-end="opacity-0"
  @click.self="closePreview()"
  style="position:fixed; inset:0; z-index:1000;
         background:rgba(0,0,0,0.92);
         display:flex; align-items:center; justify-content:center;
         padding:20px;"
>
  <!-- Close button -->
  <button
    @click="closePreview()"
    style="position:absolute; top:16px; right:20px;
           background:rgba(255,255,255,0.1); border:none;
           color:#fff; font-size:22px; width:40px; height:40px;
           border-radius:50%; cursor:pointer; display:flex;
           align-items:center; justify-content:center; z-index:10"
    title="Close (Esc)"
  >
    ✕
  </button>

  <!-- Counter -->
  <div
    style="position:absolute; top:18px; left:50%;
              transform:translateX(-50%); color:#8b949e; font-size:13px"
  >
    <span x-text="previewIndex + 1"></span>
    /
    <span x-text="previewList.length"></span>
  </div>

  <!-- Prev button -->
  <button
    @click="prevPreview()"
    :disabled="previewIndex <= 0"
    style="position:absolute; left:16px;
           background:rgba(255,255,255,0.1); border:none; color:#fff;
           font-size:28px; width:48px; height:48px; border-radius:50%;
           cursor:pointer; display:flex; align-items:center; justify-content:center"
    :style="previewIndex <= 0 ? 'opacity:0.2;cursor:not-allowed' : ''"
    title="Previous (←)"
  >
    ‹
  </button>

  <!-- Main content -->
  <div
    style="display:flex; flex-direction:column; align-items:center;
              max-width:90vw; max-height:90vh; gap:16px"
  >
    <!-- Image -->
    <div
      style="position:relative; max-height:75vh; display:flex;
                align-items:center; justify-content:center"
    >
      <img
        x-show="preview"
        :src="preview?.localPath || preview?.webPath || preview?.url"
        :alt="preview?.title || ''"
        style="max-width:85vw; max-height:72vh;
               object-fit:contain; border-radius:8px;
               box-shadow:0 8px 40px rgba(0,0,0,0.6)"
        @error="$el.style.display='none'"
      />
    </div>

    <!-- Metadata bar -->
    <div
      x-show="preview"
      style="background:rgba(22,27,34,0.95); border:1px solid #30363d;
             border-radius:10px; padding:12px 20px;
             display:flex; align-items:center; gap:20px;
             flex-wrap:wrap; justify-content:center;
             max-width:85vw"
    >
      <!-- Source badge -->
      <div style="display:flex; align-items:center; gap:6px">
        <span style="color:#8b949e; font-size:11px">SOURCE</span>
        <span
          style="background:#0d2818; color:#3fb950; padding:3px 10px;
                 border-radius:12px; font-size:12px; font-weight:600"
          x-text="preview?.source || preview?.name || '—'"
        >
        </span>
      </div>

      <!-- Category badge -->
      <div style="display:flex; align-items:center; gap:6px">
        <span style="color:#8b949e; font-size:11px">CATEGORY</span>
        <span
          style="background:#0d1f2d; color:#58a6ff; padding:3px 10px;
                 border-radius:12px; font-size:12px; font-weight:600"
          x-text="preview?.category || '—'"
        >
        </span>
      </div>

      <!-- File size -->
      <div
        x-show="preview?.size"
        style="display:flex; align-items:center; gap:6px"
      >
        <span style="color:#8b949e; font-size:11px">SIZE</span>
        <span
          style="color:#c9d1d9; font-size:12px"
          x-text="formatBytes(preview?.size)"
        >
        </span>
      </div>

      <!-- Title -->
      <div
        x-show="preview?.title || preview?.alt"
        style="color:#8b949e; font-size:12px; max-width:300px;
               white-space:nowrap; overflow:hidden; text-overflow:ellipsis"
        x-text="preview?.title || preview?.alt || ''"
      ></div>

      <!-- Divider -->
      <div style="width:1px; height:24px; background:#30363d"></div>

      <!-- Action buttons -->
      <div style="display:flex; gap:10px">
        <!-- Download -->
        <button
          @click="downloadPreview()"
          style="background:#006A4E; color:#fff; border:none;
                 padding:6px 16px; border-radius:6px; cursor:pointer;
                 font-size:13px; display:flex; align-items:center; gap:6px"
        >
          ⬇ Download
        </button>

        <!-- Open original -->
        <button
          @click="window.open(preview?.pageUrl || preview?.url, '_blank')"
          x-show="preview?.pageUrl || preview?.url"
          style="background:transparent; color:#58a6ff;
                 border:1px solid #58a6ff; padding:6px 16px;
                 border-radius:6px; cursor:pointer; font-size:13px"
        >
          ↗ Source
        </button>
      </div>
    </div>
  </div>

  <!-- Next button -->
  <button
    @click="previewNext()"
    :disabled="previewIndex >= previewList.length - 1"
    style="position:absolute; right:16px;
           background:rgba(255,255,255,0.1); border:none; color:#fff;
           font-size:28px; width:48px; height:48px; border-radius:50%;
           cursor:pointer; display:flex; align-items:center; justify-content:center"
    :style="previewIndex >= previewList.length - 1 ? 'opacity:0.2;cursor:not-allowed' : ''"
    title="Next (→)"
  >
    ›
  </button>
</div>
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## PART 4 — CSS additions to <style> block

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

```css
/* Image card thumbnail wrapper */
.img-thumb-wrap {
  position: relative;
  overflow: hidden;
  height: 140px;
  background: var(--surface2);
}
.img-thumb-wrap img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.2s ease;
}
.img-card:hover .img-thumb-wrap img {
  transform: scale(1.05);
}

/* Hover overlay */
.img-hover-overlay {
  position: absolute;
  inset: 0;
  background: rgba(0, 106, 78, 0.75);
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  transition: opacity 0.2s ease;
  color: #fff;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.5px;
}
.img-card:hover .img-hover-overlay {
  opacity: 1;
}

/* Cursor for clickable cards */
.img-card {
  cursor: pointer;
}
```

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

## BUILD & TEST

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1. npm run build → 0 errors
2. node dist/server.js
3. Open http://localhost:4000
4. Run a scrape with a few images
5. Verify:
   - Hovering a card shows green overlay with 🔍 Preview
   - Clicking opens fullscreen lightbox
   - ← → arrow keys navigate between images
   - ESC closes the modal
   - Counter shows "3 / 47" etc.
   - Download button saves the image
   - Source button opens original page in new tab
   - Works on both Live Scrape tab and Gallery tab
   - Clicking outside the image closes the modal

```

```
