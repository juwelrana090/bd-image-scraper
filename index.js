#!/usr/bin/env node
'use strict';

require('dotenv').config();

const path                   = require('path');
const fs                     = require('fs-extra');
const chalk                  = require('chalk');
const { Command }            = require('commander');
const { SingleBar, Presets } = require('cli-progress');
const pLimit                 = require('p-limit');

const { scrapers, createScraper } = require('./scrapers');
const Downloader                  = require('./Downloader');
const { sleep }                   = require('./utils');

// ─── Program ──────────────────────────────────────────────────────────────────

const program = new Command();

program
  .name('bd-scraper')
  .description('🇧🇩  Image scraper for Bangladeshi news websites')
  .version('1.0.0');

// ─── scrape command ────────────────────────────────────────────────────────────

program
  .command('scrape')
  .alias('s')
  .description('Scrape and download images')
  .option(
    '-s, --source <key>',
    `Source key or comma-list or "all"  [${Object.keys(scrapers).join('|')}|all]`,
    'all',
  )
  .option('-c, --category <slug>',   'Category (bangladesh|sports|entertainment|…)',  'bangladesh')
  .option('-l, --limit <n>',         'Max images per source',                          '30')
  .option('-o, --output <dir>',      'Output directory',                               process.env.OUTPUT_DIR || './output')
  .option('-C, --concurrency <n>',   'Concurrent downloads',                           process.env.DOWNLOAD_CONCURRENCY || '3')
  .option('-d, --delay <ms>',        'Delay between site requests (ms)',               process.env.REQUEST_DELAY || '1500')
  .option('--no-download',           'Collect URLs only — skip downloading')
  .option('--export-json',           'Save image metadata as JSON',                    false)
  .option('--verbose',               'Print result for each individual download',      false)
  .action(async (opts) => {
    const itemLimit  = parseInt(opts.limit,       10);
    const concLimit  = parseInt(opts.concurrency, 10);
    const delayMs    = parseInt(opts.delay,        10);
    const outputDir  = path.resolve(opts.output);

    const sourceKeys = opts.source === 'all'
      ? Object.keys(scrapers)
      : opts.source.split(',').map((s) => s.trim()).filter(Boolean);

    printHeader({ sourceKeys, category: opts.category, itemLimit, outputDir });
    await fs.ensureDir(outputDir);

    // ── Phase 1: Scrape ──────────────────────────────────────────────────────
    console.log(chalk.bold('\n📡  Scraping image URLs…\n'));

    const allImages = [];

    for (let i = 0; i < sourceKeys.length; i++) {
      const key = sourceKeys[i];
      let scraper;

      try {
        scraper = createScraper(key);
      } catch (e) {
        console.log(`  ${chalk.red('✗')}  ${chalk.bold(key)}: ${e.message}`);
        continue;
      }

      process.stdout.write(`  ${chalk.yellow('⟳')}  ${chalk.bold(scraper.name)}… `);

      try {
        const imgs = await scraper.getImageUrls({ category: opts.category, limit: itemLimit });
        console.log(chalk.green(`${imgs.length} images found`));
        allImages.push(...imgs);
      } catch (err) {
        console.log(chalk.red(`failed — ${err.message}`));
      }

      // Polite delay between different sites (skip after last one)
      if (i < sourceKeys.length - 1) await sleep(delayMs);
    }

    const total = allImages.length;
    console.log(`\n${chalk.bold('Total images found:')} ${chalk.green.bold(total)}\n`);

    if (total === 0) {
      console.log(chalk.yellow('Nothing to download. Try a different category or source.'));
      process.exit(0);
    }

    // ── Export metadata ──────────────────────────────────────────────────────
    if (opts.exportJson) {
      const stamp   = new Date().toISOString().replace(/[:.]/g, '-');
      const outFile = path.join(outputDir, `metadata_${stamp}.json`);
      await fs.writeJson(outFile, allImages, { spaces: 2 });
      console.log(chalk.gray(`  Metadata saved → ${outFile}\n`));
    }

    if (!opts.download) {
      console.log(chalk.gray('--no-download: skipping downloads.\n'));
      if (opts.verbose) allImages.forEach((img) => console.log(chalk.gray(`  ${img.url}`)));
      return;
    }

    // ── Phase 2: Download ────────────────────────────────────────────────────
    console.log(chalk.bold('⬇️   Downloading…\n'));

    const downloader = new Downloader({ outputDir });
    const limiter    = pLimit(concLimit);

    if (opts.verbose) {
      // ── Verbose mode: print each result, no bar ──────────────────────────
      const tasks = allImages.map((img) =>
        limiter(async () => {
          const result = await downloader.download(img);
          const icon =
            result.status === 'downloaded' ? chalk.green('✓') :
            result.status === 'skipped'    ? chalk.gray('⊘')  :
                                             chalk.red('✗');
          const label = result.status === 'downloaded'
            ? chalk.green('downloaded')
            : result.status === 'skipped'
            ? chalk.gray('skipped')
            : chalk.red(`failed: ${result.error}`);
          console.log(`  ${icon}  [${label}]  ${img.url}`);
        }),
      );
      await Promise.all(tasks);

    } else {
      // ── Progress bar mode ─────────────────────────────────────────────────
      const bar = new SingleBar(
        {
          format:
            chalk.cyan('Progress') +
            ' |{bar}| {percentage}%  {value}/{total}  ' +
            chalk.green('{downloaded}✓') + '  ' +
            chalk.red('{failed}✗') + '  ' +
            chalk.gray('{skipped}⊘'),
          hideCursor:     true,
          clearOnComplete: false,
        },
        Presets.shades_classic,
      );

      bar.start(total, 0, { downloaded: 0, failed: 0, skipped: 0 });

      const tasks = allImages.map((img) =>
        limiter(async () => {
          await downloader.download(img);
          const s = downloader.stats;
          bar.increment(1, { downloaded: s.downloaded, failed: s.failed, skipped: s.skipped });
        }),
      );

      await Promise.all(tasks);
      bar.stop();
    }

    printSummary(downloader.stats, outputDir);
  });

// ─── list command ──────────────────────────────────────────────────────────────

program
  .command('list')
  .alias('l')
  .description('List all available sources and their supported categories')
  .action(() => {
    console.log(chalk.bold.green('\n🇧🇩  Registered Sources\n'));

    for (const [key, ScraperClass] of Object.entries(scrapers)) {
      const s    = new ScraperClass();
      const cats = Object.keys(s.categories).join(', ');

      console.log(
        `  ${chalk.cyan.bold(key.padEnd(15))}  ` +
        `${chalk.white(s.name.padEnd(20))}  ` +
        chalk.gray(s.baseUrl),
      );
      console.log(
        `  ${' '.repeat(15)}  ` +
        chalk.gray(`categories: ${cats}\n`),
      );
    }
  });

// ─── Helpers ──────────────────────────────────────────────────────────────────

function printHeader({ sourceKeys, category, itemLimit, outputDir }) {
  const hr = chalk.gray('─'.repeat(48));
  console.log(chalk.bold.green('\n🇧🇩  BD Image Scraper'));
  console.log(hr);
  console.log(`  ${chalk.cyan('Sources  ')}  ${sourceKeys.join(', ')}`);
  console.log(`  ${chalk.cyan('Category ')}  ${category}`);
  console.log(`  ${chalk.cyan('Limit    ')}  ${itemLimit} per source`);
  console.log(`  ${chalk.cyan('Output   ')}  ${outputDir}`);
  console.log(hr);
}

function printSummary(stats, outputDir) {
  const hr = chalk.gray('─'.repeat(48));
  console.log('\n' + chalk.bold('📊  Summary'));
  console.log(hr);
  console.log(`  ${chalk.green('✓  Downloaded')}  ${stats.downloaded}`);
  console.log(`  ${chalk.red('✗  Failed   ')}  ${stats.failed}`);
  console.log(`  ${chalk.gray('⊘  Skipped  ')}  ${stats.skipped}`);
  console.log(`  ${chalk.blue('📁  Saved to ')}  ${outputDir}`);
  console.log(hr + '\n');
}

// ─── Parse ────────────────────────────────────────────────────────────────────

program.parse(process.argv);
