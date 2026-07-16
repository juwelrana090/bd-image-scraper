# 🇧🇩 BD Image Scraper

A Node.js CLI tool to scrape and download editorial images from popular Bangladeshi news websites. Built with Axios + Cheerio — no headless browser needed.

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
cp .env.example .env   # optional — tweak output dir / concurrency
```

---

## Usage

### List all sources and their categories

```bash
node src/index.js list
```

### Scrape from all sources (default: bangladesh category, 30 images each)

```bash
node src/index.js scrape
```

### Common examples

```bash
# Sports images from Prothom Alo — 50 images
node src/index.js scrape -s prothomalo -c sports -l 50

# Entertainment from two sources
node src/index.js scrape -s bdnews24,jugantor -c entertainment -l 40

# All sources, technology category, saved to a custom folder
node src/index.js scrape -c technology -o ./tech-images

# Collect URLs only — no download, export metadata JSON
node src/index.js scrape --no-download --export-json

# Print each individual download result (verbose)
node src/index.js scrape -s dailystar -c sports --verbose

# Slow down requests (polite mode)
node src/index.js scrape -d 3000 -C 1
```

---

## Options (`scrape` command)

| Flag                  | Default        | Description                           |
|-----------------------|----------------|---------------------------------------|
| `-s, --source <key>`  | `all`          | Source key, comma-list, or `all`      |
| `-c, --category <slug>` | `bangladesh` | Category slug (see `list` command)    |
| `-l, --limit <n>`     | `30`           | Max images per source                 |
| `-o, --output <dir>`  | `./output`     | Root output directory                 |
| `-C, --concurrency <n>` | `3`          | Parallel downloads                    |
| `-d, --delay <ms>`    | `1500`         | Delay between site scrape requests    |
| `--no-download`       | —              | Skip downloading; only collect URLs   |
| `--export-json`       | —              | Write image metadata to a JSON file   |
| `--verbose`           | —              | Print result for each download        |

---

## Output Structure

```
output/
├── Prothom_Alo/
│   ├── bangladesh/
│   │   ├── a1b2c3d4e5_headline_text.jpg
│   │   └── ...
│   └── sports/
├── The_Daily_Star/
│   └── entertainment/
├── BDNews24/
├── Bangla_Tribune/
└── Jugantor/
```

Filenames follow the pattern `<urlHash>_<article title>.<ext>`. The hash ensures duplicate URLs are never re-downloaded.

---

## Environment Variables

Copy `.env.example` to `.env` and adjust as needed:

```env
OUTPUT_DIR=./output
DOWNLOAD_CONCURRENCY=3
REQUEST_DELAY=1500

# Optional proxy
# HTTP_PROXY=http://your-proxy:8080
```

---

## Adding a New Scraper

1. Create `src/scrapers/MySiteScraper.js` extending `BaseScraper`
2. Implement `get categories()` and `async getImageUrls({ category, limit })`
3. Register it in `src/scrapers/index.js`

That's it — the CLI picks it up automatically.

---

## Notes

- The scraper adds a configurable delay between site requests to be respectful.
- Always check a site's `robots.txt` and Terms of Service before large-scale scraping.
- For personal / research use only.
