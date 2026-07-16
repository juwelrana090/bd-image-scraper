# 🇧🇩 BD Image Scraper

A **TypeScript** CLI tool to scrape and download editorial images from popular Bangladeshi news websites. Built with Axios + Cheerio — no headless browser needed.

---

## Supported Sites

| Key             | Site             | URL                              |
|-----------------|------------------|----------------------------------|
| `prothomalo`    | Prothom Alo      | https://www.prothomalo.com       |
| `dailystar`     | The Daily Star   | https://www.thedailystar.net     |
| `bdnews24`      | BDNews24         | https://bdnews24.com             |
| `banglatribune` | Bangla Tribune   | https://www.banglatribune.com    |
| `jugantor`      | Jugantor         | https://www.jugantor.com         |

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

| Flag                    | Default        | Description                        |
|-------------------------|----------------|------------------------------------|
| `-s, --source <key>`    | `all`          | Source key, comma-list, or `all`   |
| `-c, --category <slug>` | `bangladesh`   | Category slug (see `list`)         |
| `-l, --limit <n>`       | `30`           | Max images per source              |
| `-o, --output <dir>`    | `./output`     | Root output directory              |
| `-C, --concurrency <n>` | `3`            | Parallel downloads                 |
| `-d, --delay <ms>`      | `1500`         | Delay between site requests        |
| `--no-download`         | —              | Skip downloading; collect URLs     |
| `--export-json`         | —              | Write metadata to a JSON file      |
| `--verbose`             | —              | Print result per download          |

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

# Optional
# USER_AGENT=Mozilla/5.0 ...
# HTTP_PROXY=http://your-proxy:8080
```

---

## Project Structure

```
src/
├── scrapers/
│   ├── BaseScraper.ts          ← abstract base, Axios client, URL helpers
│   ├── ProthomAloScraper.ts
│   ├── DailyStarScraper.ts
│   ├── BDNews24Scraper.ts
│   ├── BanglaTribuneScraper.ts
│   ├── JugantorScraper.ts
│   └── index.ts                ← registry + createScraper() factory
├── types.ts                    ← all shared interfaces / discriminated unions
├── utils.ts                    ← sleep, hashUrl, sanitizeFilename, …
├── Downloader.ts               ← download with retry, dedup, stats
└── index.ts                    ← Commander CLI
```

---

## Adding a New Scraper

1. Create `src/scrapers/MySiteScraper.ts` extending `BaseScraper`
2. Implement the two abstract members:
   ```ts
   get categories(): Record<string, string> { … }
   async getImageUrls(opts: ScrapeOptions): Promise<ImageRecord[]> { … }
   ```
3. Register it in `src/scrapers/index.ts`:
   ```ts
   mysite: MySiteScraper,
   ```

The CLI picks it up automatically on next build.

---

## Notes

- The scraper adds a configurable delay between site requests — be respectful.
- Always check a site's `robots.txt` and Terms of Service before large-scale scraping.
- For personal / research use only.
