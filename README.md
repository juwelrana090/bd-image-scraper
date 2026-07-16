# 🇧🇩 BD Image Scraper

A **TypeScript** CLI tool to scrape and download editorial images from popular Bangladeshi news websites. Built with Axios + Cheerio — no headless browser needed.

---

## Supported Sites

| Key             | Site           | URL                             |
| --------------- | -------------- | ------------------------------- |
| `prothomalo`    | Prothom Alo    | https://www.prothomalo.com      |
| `dailystar`     | The Daily Star | https://www.thedailystar.net    |
| `bdnews24`      | BDNews24       | https://bdnews24.com            |
| `banglatribune` | Bangla Tribune | https://www.banglatribune.com   |
| `jugantor`      | Jugantor       | https://www.jugantor.com        |
| `google`        | Google Images  | https://images.google.com (API) |

---

## Installation

```bash
npm install
cp .env.example .env    # optional — tweak output dir / concurrency
```

---

## Usage

### Build first (or use dev mode)

```bash
npm run build           # compile src/ → dist/
npm run dev -- scrape   # run directly with ts-node (no build needed)
```

### List all sources and categories

```bash
node dist/index.js list
# or
npm run list
```

### Scrape examples

```bash
# All sources, bangladesh category, 30 images each (default)
node dist/index.js scrape

# Sports from Prothom Alo, 50 images
node dist/index.js scrape -s prothomalo -c sports -l 50

# Entertainment from two sources
node dist/index.js scrape -s bdnews24,jugantor -c entertainment -l 40

# Google Images - Bangladeshi people portraits, 100 images
node dist/index.js scrape -s google -c people -l 100

# Google Images - Traditional dress/culture
node dist/index.js scrape -s google -c traditional -l 50

# All sources, custom output folder
node dist/index.js scrape -c technology -o ./tech-images

# Collect URLs only — no download, export metadata JSON
node dist/index.js scrape --no-download --export-json

# Per-file verbose output
node dist/index.js scrape -s dailystar -c sports --verbose

# Slow/polite mode
node dist/index.js scrape -d 3000 -C 1
```

---

## CLI Options (`scrape`)

| Flag                    | Default      | Description                      |
| ----------------------- | ------------ | -------------------------------- |
| `-s, --source <key>`    | `all`        | Source key, comma-list, or `all` |
| `-c, --category <slug>` | `bangladesh` | Category slug (see `list`)       |
| `-l, --limit <n>`       | `30`         | Max images per source            |
| `-o, --output <dir>`    | `./output`   | Root output directory            |
| `-C, --concurrency <n>` | `3`          | Parallel downloads               |
| `-d, --delay <ms>`      | `1500`       | Delay between site requests      |
| `--no-download`         | —            | Skip downloading; collect URLs   |
| `--export-json`         | —            | Write metadata to a JSON file    |
| `--verbose`             | —            | Print result per download        |

---

## Output Structure

```
output/
├── Prothom_Alo/
│   ├── bangladesh/
│   │   ├── a1b2c3d4e5_article_headline.jpg
│   │   └── ...
│   └── sports/
├── The_Daily_Star/
├── BDNews24/
├── Bangla_Tribune/
└── Jugantor/
```

Filenames follow `<urlHash>_<title>.<ext>`. The hash guarantees idempotent re-runs — existing files are skipped automatically.

---

## Environment Variables

Copy `.env.example` → `.env`:

```env
OUTPUT_DIR=./output
DOWNLOAD_CONCURRENCY=3
REQUEST_DELAY=1500

# SerpAPI (Google Images) - 100 free searches/month
SERPAPI_KEY=your_serpapi_key_here

# Pexels (free tier)
PEXELS_API_KEY=your_pexels_key_here

# Unsplash (free tier)
UNSPLASH_ACCESS_KEY=your_unsplash_key_here

# Optional
# USER_AGENT=Mozilla/5.0 ...
# HTTP_PROXY=http://your-proxy:8080
```

### API Key Setup

#### Google Images (via SerpAPI) - FREE: 100 searches/month

The Google Custom Search JSON API is permanently closed to new projects (2025). We use **SerpAPI** as a modern alternative:

1. **Get SerpAPI Key**: [Free signup at serpapi.com](https://serpapi.com) - 100 searches/month free
2. **Update `.env`**: Add your `SERPAPI_KEY`

#### Pexels - FREE tier available

1. **Get API Key**: [Sign up at pexels.com/api](https://www.pexels.com/api/)
2. **Update `.env`**: Add your `PEXELS_API_KEY`

#### Unsplash - FREE tier available

1. **Get Access Key**: [Sign up at unsplash.com/developers](https://unsplash.com/developers)
2. **Update `.env`**: Add your `UNSPLASH_ACCESS_KEY`

#### Wikimedia Commons - No API key required! ✅

Completely free with no setup needed. Works immediately.

---

## Project Structure

```
src/
├── BaseScraper.ts          ← abstract base, Axios client, URL helpers
├── ProthomAloScraper.ts
├── DailyStarScraper.ts
├── BDNews24Scraper.ts
├── BanglaTribuneScraper.ts
├── JugantorScraper.ts
├── types.ts                ← all shared interfaces / discriminated unions
├── utils.ts                ← sleep, hashUrl, sanitizeFilename, …
├── Downloader.ts           ← download with retry, dedup, stats
└── index.ts                ← Commander CLI
```

---

## Adding a New Scraper

1. Create `src/MySiteScraper.ts` extending `BaseScraper`
2. Implement the two abstract members:
   ```ts
   get categories(): Record<string, string> { … }
   async getImageUrls(opts: ScrapeOptions): Promise<ImageRecord[]> { … }
   ```
3. Register it in `src/index.ts` in the scrapers object:
   ```ts
   mysite: MySiteScraper,
   ```

The CLI picks it up automatically on next build.

---

## Notes

- The scraper adds a configurable delay between site requests — be respectful.
- Always check a site's `robots.txt` and Terms of Service before large-scale scraping.
- For personal / research use only.

Setup Required:
Users need to add these to their .env file:

GOOGLE_API_KEY=your_google_api_key_here
GOOGLE_CSE_ID=your_custom_search_engine_id_here
Example Usage:

# Scrape Bangladeshi people images from Google

npm run dev -- scrape -s google -c people -l 100

# Traditional dress/culture

npm run dev -- scrape -s google -c traditional -l 50

https://console.cloud.google.com/apis/credentials?project=eloan-2c90c

https://programmablesearchengine.google.com/controlpanel/all

🚀 Usage:
Quick start (all-in-one):

npm run dataset:full
Step-by-step:

# 1. Build dataset (500+ images recommended for training)

npm run build
node dist/index.js dataset --limit 200

# 2. Process faces

pip install -r scripts/requirements.txt # one-time setup
python scripts/build_dataset.py --input ./dataset/raw --output ./dataset/faces
Face dataset command options:

-s, --source <keys> # Sources (default: "free")
-l, --limit <n> # Images per query (default: 100)  
-o, --output <dir> # Raw output dir (default: ./dataset/raw)
--process # Auto-run Python processor
🎓 Ready for ML Training:
The dataset/faces/ directory contains:

25 high-quality 112×112 face images
Standard ArcFace alignment (compatible with InsightFace fine-tuning)
Comprehensive metadata (confidence, sharpness, bbox, face size)
JSONL format (easy for ML training loops)
