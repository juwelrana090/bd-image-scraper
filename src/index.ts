#!/usr/bin/env node

import 'dotenv/config';
import axios from 'axios';
import { Command } from 'commander';
import chalk from 'chalk';
import { Downloader } from './Downloader';
import { BaseScraper } from './BaseScraper';
import { ProthomAloScraper } from './ProthomAloScraper';
import { DailyStarScraper } from './DailyStarScraper';
import { BDNews24Scraper } from './BDNews24Scraper';
import { BanglaTribuneScraper } from './BanglaTribuneScraper';
import { JugantorScraper } from './JugantorScraper';
import { GoogleImagesScraper } from './GoogleImagesScraper';
import { WikimediaScraper } from './WikimediaScraper';
import { PexelsScraper } from './PexelsScraper';
import { UnsplashScraper } from './UnsplashScraper';
import { OpenverseScraper } from './OpenverseScraper';
import { PixabayScraper } from './PixabayScraper';
import type { ImageRecord } from './types';

export { BaseScraper };

// ─── Registry ────────────────────────────────────────────────────────────────

type ScraperConstructor = new () => BaseScraper;

export const scraperRegistry: Record<string, ScraperConstructor> = {
  prothomalo:    ProthomAloScraper,
  dailystar:     DailyStarScraper,
  bdnews24:      BDNews24Scraper,
  banglatribune: BanglaTribuneScraper,
  jugantor:      JugantorScraper,
  google:        GoogleImagesScraper,
  wikimedia:     WikimediaScraper,
  pexels:        PexelsScraper,
  unsplash:      UnsplashScraper,
  openverse:     OpenverseScraper,
  pixabay:       PixabayScraper,
};

export function createScraper(key: string): BaseScraper {
  const Ctor = scraperRegistry[key];
  if (!Ctor) {
    throw new Error(
      `Unknown scraper "${key}". Available: ${Object.keys(scraperRegistry).join(', ')}`,
    );
  }
  return new Ctor();
}

// ─── CLI Setup ───────────────────────────────────────────────────────────────

const program = new Command();

program
  .name('bd-scraper')
  .description('Scrape and download images from Bangladeshi news sites')
  .version('2.0.0');

// ─── List Command ────────────────────────────────────────────────────────────

program
  .command('list')
  .description('List all available sources and their categories')
  .action(() => {
    console.log(chalk.bold.cyan('\n📰 Available Sources:\n'));

    for (const [key, ScraperConstructor] of Object.entries(scraperRegistry)) {
      const scraper = new ScraperConstructor();
      console.log(chalk.yellow(`• ${scraper.name}`) + chalk.gray(` (${key})`));

      console.log(chalk.gray('  Categories:'));
      for (const [catKey, catName] of Object.entries(scraper.categories)) {
        console.log(chalk.gray(`    - ${catKey}: ${catName}`));
      }
      console.log('');
    }
  });

// ─── Test Command ────────────────────────────────────────────────────────────

program
  .command('test')
  .alias('t')
  .description('Test API key configurations')
  .action(async () => {
    console.log(chalk.bold.cyan('\n🔍 Testing API Configurations\n'));

    const results: Record<string, { status: string; note: string }> = {};

    // Test Google (SerpAPI)
    try {
      const serpApiKey = process.env['SERPAPI_KEY'];

      if (serpApiKey) {
        await axios.get('https://serpapi.com/search.json', {
          params: { engine: 'google_images', q: 'test', api_key: serpApiKey, num: 1 },
        });
        results.google = { status: '✅ OK', note: 'SerpAPI (Google Images) working' };
      } else {
        results.google = { status: '⚠️  SKIP', note: 'SERPAPI_KEY not set' };
      }
    } catch (error: any) {
      results.google = { status: '❌ FAIL', note: error.message.substring(0, 60) + '...' };
    }

    // Test Pexels
    try {
      const pexelsKey = process.env['PEXELS_API_KEY'];
      if (pexelsKey) {
        await axios.get('https://api.pexels.com/v1/search', {
          headers: { Authorization: pexelsKey },
          params: { query: 'test', per_page: 1 },
        });
        results.pexels = { status: '✅ OK', note: 'Pexels API working' };
      } else {
        results.pexels = { status: '⚠️  SKIP', note: 'PEXELS_API_KEY not set' };
      }
    } catch (error: any) {
      results.pexels = { status: '❌ FAIL', note: error.message.substring(0, 60) + '...' };
    }

    // Test Unsplash
    try {
      const unsplashKey = process.env['UNSPLASH_ACCESS_KEY'];
      if (unsplashKey) {
        await axios.get('https://api.unsplash.com/search/photos', {
          headers: { Authorization: `Client-ID ${unsplashKey}`, 'Accept-Version': 'v1' },
          params: { query: 'test', per_page: 1 },
        });
        results.unsplash = { status: '✅ OK', note: 'Unsplash API working' };
      } else {
        results.unsplash = { status: '⚠️  SKIP', note: 'UNSPLASH_ACCESS_KEY not set' };
      }
    } catch (error: any) {
      results.unsplash = { status: '❌ FAIL', note: error.message.substring(0, 60) + '...' };
    }

    // Test Wikimedia (always test - no key needed)
    try {
      await axios.get('https://commons.wikimedia.org/w/api.php', {
        headers: {
          'User-Agent': 'BDImageScraper/2.0.0 (Educational/Personal use only)',
        },
        params: {
          action: 'query',
          generator: 'search',
          gsrsearch: 'test',
          gsrnamespace: 6,
          gsrlimit: 1,
          prop: 'imageinfo',
          iiprop: 'url',
          format: 'json',
          origin: '*',
        },
      });
      results.wikimedia = { status: '✅ OK', note: 'Wikimedia Commons API working' };
    } catch (error: any) {
      results.wikimedia = { status: '❌ FAIL', note: error.message.substring(0, 60) + '...' };
    }

    // Print results table
    console.log(chalk.bold('┌─────────────┬────────┬──────────────────────────────────────┐'));
    console.log(chalk.bold('│ Source      │ Status │ Note                                 │'));
    console.log(chalk.bold('├─────────────┼────────┼──────────────────────────────────────┤'));

    for (const [source, result] of Object.entries(results)) {
      const sourceCol = source.padEnd(11);
      const statusCol = result.status.padEnd(8);
      const noteCol = result.note.padEnd(38);
      console.log(`│ ${sourceCol} │ ${statusCol} │ ${noteCol} │`);
    }

    console.log(chalk.bold('└─────────────┴────────┴──────────────────────────────────────┘\n'));

    // Summary
    const working = Object.values(results).filter(r => r.status === '✅ OK').length;
    const failed = Object.values(results).filter(r => r.status === '❌ FAIL').length;
    const skipped = Object.values(results).filter(r => r.status === '⚠️  SKIP').length;

    console.log(chalk.gray(`Total: ${Object.keys(results).length} sources`));
    console.log(chalk.green(`✅ Working: ${working}`));
    console.log(chalk.red(`❌ Failed: ${failed}`));
    console.log(chalk.yellow(`⚠️  Skipped: ${skipped}\n`));

    if (failed > 0) {
      console.log(chalk.yellow('💡 Tip: Wikimedia works immediately without any API keys!\n'));
    }
  });

// ─── Dataset Command ─────────────────────────────────────────────────────────

program
  .command('dataset')
  .alias('d')
  .description('Build a face image dataset for NID face matching training')
  .option('-s, --source <keys>', 'Sources comma-separated or "free"', 'free')
  .option('-l, --limit <n>', 'Images per source per query', '100')
  .option('-o, --output <dir>', 'Raw images output dir', './dataset/raw')
  .option('--process', 'Run Python face processor after download')
  .action(async (opts) => {
    const path = await import('path');
    const fs = await import('fs-extra');

    // "free" expands to: openverse,wikimedia,pixabay (if key set)
    const freeSources = ['openverse', 'wikimedia'];
    if (process.env['PIXABAY_API_KEY']) freeSources.push('pixabay');

    const sourceKeys =
      opts.source === 'free'
        ? freeSources
        : opts.source.split(',').map((s: string) => s.trim());

    const limit = parseInt(opts.limit);
    const outputDir = path.resolve(opts.output);

    // Face-optimised query categories — cycle through all of them
    const faceCategories = [
      'face',
      'headshot',
      'portrait',
      'people',
      'women',
      'men',
    ];

    console.log(chalk.bold.green('\n🇧🇩  Building Face Dataset\n'));
    console.log(chalk.gray(`Sources: ${sourceKeys.join(', ')}`));
    console.log(chalk.gray(`Queries: ${faceCategories.join(', ')}`));
    console.log(chalk.gray(`Limit:   ${limit} per source per query\n`));

    await fs.ensureDir(outputDir);

    const downloader = new Downloader({ outputDir });
    let totalImages = 0;

    for (const sourceKey of sourceKeys) {
      if (!scraperRegistry[sourceKey]) continue;
      const scraper = createScraper(sourceKey);

      for (const category of faceCategories) {
        // Skip if this scraper doesn't have this category
        if (!scraper.categories[category]) continue;

        console.log(chalk.yellow(`⟳ ${scraper.name} / ${category}...`));
        try {
          const imgs = await scraper.getImageUrls({ category, limit });
          console.log(chalk.gray(`  found ${imgs.length} images`));

          for (const img of imgs) {
            const result = await downloader.download(img);
            if (result.status === 'downloaded') {
              totalImages++;
              process.stdout.write(chalk.green('.'));
            }
          }
          console.log();
        } catch (err) {
          const msg =
            err instanceof Error ? err.message.split('\n')[0] : String(err);
          console.log(chalk.red(`  ✗ ${msg}`));
        }

        await new Promise((r) => setTimeout(r, 800));
      }
    }

    console.log(
      chalk.bold.green(
        `\n✓ Downloaded ${totalImages} raw images → ${outputDir}\n`,
      ),
    );
    console.log(chalk.cyan('Next step — extract faces:'));
    console.log(
      chalk.white(
        `  python scripts/build_dataset.py --input ${outputDir} --output ./dataset/faces\n`,
      ),
    );

    if (opts.process) {
      console.log(chalk.yellow('\nRunning face processor...\n'));
      const { execSync } = await import('child_process');
      try {
        execSync(
          `python scripts/build_dataset.py --input "${outputDir}" --output ./dataset/faces`,
          { stdio: 'inherit' },
        );
      } catch {
        console.log(chalk.red('Python script failed. Run it manually.'));
      }
    }
  });

// ─── Scrape Command ──────────────────────────────────────────────────────────

program
  .command('scrape')
  .description('Scrape images from news sites')
  .option('-s, --source <keys>', 'Source key(s), comma-separated, or "all"', 'all')
  .option('-c, --category <slug>', 'Category slug', 'bangladesh')
  .option('-l, --limit <number>', 'Max images per source', '30')
  .option('-o, --output <dir>', 'Output directory', './output')
  .option('-C, --concurrency <number>', 'Parallel downloads', '3')
  .option('-d, --delay <ms>', 'Delay between requests (ms)', '1500')
  .option('--no-download', 'Skip downloading, only collect URLs')
  .option('--export-json', 'Export metadata to JSON file')
  .option('--verbose', 'Verbose output per download')
  .action(async (options) => {
    const sources = options.source === 'all'
      ? Object.keys(scraperRegistry)
      : options.source.split(',').map((s: string) => s.trim());

    const limit = parseInt(options.limit);
    const concurrency = parseInt(options.concurrency);
    const delay = Math.min(parseInt(options.delay) || 1500, 10_000); // max 10s safety cap

    console.log(chalk.bold.cyan(`\n🔍 Starting scrape...\n`));
    console.log(chalk.gray(`Sources: ${sources.join(', ')}`));
    console.log(chalk.gray(`Category: ${options.category}`));
    console.log(chalk.gray(`Limit: ${limit} per source\n`));

    const allImages: ImageRecord[] = [];

    for (const sourceKey of sources) {
      if (!scraperRegistry[sourceKey]) {
        console.log(chalk.red(`❌ Unknown source: ${sourceKey}`));
        continue;
      }

      const scraper = createScraper(sourceKey);

      try {
        console.log(chalk.yellow(`📰 Scraping ${scraper.name}...`));

        const images = await scraper.getImageUrls({
          category: options.category,
          limit,
        });

        console.log(chalk.green(`✅ Found ${images.length} images from ${scraper.name}`));
        allImages.push(...images);

        // Rate limiting between sources
        if (sources.indexOf(sourceKey) < sources.length - 1) {
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      } catch (error) {
        console.log(chalk.red(`❌ Error scraping ${scraper.name}:`), error);
      }
    }

    console.log(chalk.bold.cyan(`\n📊 Total images collected: ${allImages.length}\n`));

    if (!options.download) {
      console.log(chalk.gray('⏭️  Skipping download (no-download flag set)'));

      if (options.exportJson) {
        // Export JSON if requested
      }
      return;
    }

    // Download images
    const downloader = new Downloader({
      outputDir: options.output,
    });

    // Download images one by one (or implement concurrency if needed)
    for (const image of allImages) {
      const result = await downloader.download(image);

      if (options.verbose) {
        if (result.status === 'downloaded') {
          console.log(chalk.green(`✅ Downloaded: ${image.title}`));
        } else if (result.status === 'skipped') {
          console.log(chalk.gray(`⏭️  Skipped: ${image.title}`));
        } else if (result.status === 'failed') {
          console.log(chalk.red(`❌ Failed: ${image.title} - ${result.error}`));
        }
      }

      // Add small delay between downloads
      await new Promise(resolve => setTimeout(resolve, 200));
    }

    const stats = downloader.stats;

    console.log(chalk.bold.cyan(`\n✨ Download complete!\n`));
    console.log(chalk.gray(`Total: ${stats.total}`));
    console.log(chalk.green(`Success: ${stats.downloaded}`));
    console.log(chalk.red(`Failed: ${stats.failed}`));
    console.log(chalk.gray(`Skipped: ${stats.skipped}\n`));
  });

// ─── Execute ─────────────────────────────────────────────────────────────────

// Only run CLI when this file is executed directly (not when imported)
if (require.main === module) {
  program.parse();
}
