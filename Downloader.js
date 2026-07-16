'use strict';

const axios  = require('axios');
const fs     = require('fs-extra');
const path   = require('path');
const { getExtFromUrl, hashUrl, sanitizeFilename, formatBytes } = require('./utils');

/** Skip files smaller than this — they are almost certainly trackers or error responses */
const MIN_FILE_SIZE = 2048; // 2 KB

class Downloader {
  /**
   * @param {object} opts
   * @param {string} opts.outputDir   Root directory for saved images
   * @param {number} [opts.timeout]   Per-request timeout in ms (default 15 000)
   * @param {number} [opts.retries]   Retry attempts on failure (default 2)
   */
  constructor({ outputDir, timeout = 15_000, retries = 2 }) {
    this.outputDir  = outputDir;
    this.timeout    = timeout;
    this.retries    = retries;

    this.downloaded = 0;
    this.failed     = 0;
    this.skipped    = 0;
  }

  // ─── Public API ────────────────────────────────────────────────────────────

  /**
   * Download a single image.
   *
   * Output path: `<outputDir>/<source>/<category>/<hash>_<title>.<ext>`
   *
   * @param {import('./scrapers/BaseScraper').ImageRecord} imageData
   * @param {Function} [onProgress]  Called after each attempt with a status object
   * @returns {Promise<DownloadResult>}
   */
  async download(imageData, onProgress) {
    const { url, title = '', source = 'unknown', category = 'general' } = imageData;

    // ── Build output path ────────────────────────────────────────────────────
    const dir = path.join(
      this.outputDir,
      sanitizeFilename(source),
      sanitizeFilename(category),
    );
    await fs.ensureDir(dir);

    const ext      = getExtFromUrl(url);
    const hash     = hashUrl(url);
    const slug     = title ? `_${sanitizeFilename(title).substring(0, 50)}` : '';
    const filename = `${hash}${slug}${ext}`;
    const filepath = path.join(dir, filename);

    // ── Skip if already on disk ──────────────────────────────────────────────
    if (await fs.pathExists(filepath)) {
      this.skipped++;
      onProgress?.({ status: 'skipped', url, filepath });
      return { status: 'skipped', filepath };
    }

    // ── Attempt download (with retries) ──────────────────────────────────────
    let lastErr;
    for (let attempt = 0; attempt <= this.retries; attempt++) {
      try {
        const result = await this._fetchAndSave(url, filepath);
        this.downloaded++;
        onProgress?.({ status: 'downloaded', url, filepath, bytes: result.bytes });
        return { status: 'downloaded', filepath, bytes: result.bytes };
      } catch (err) {
        lastErr = err;
        await fs.remove(filepath).catch(() => {});
        if (attempt < this.retries) await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }
    }

    this.failed++;
    onProgress?.({ status: 'failed', url, error: lastErr.message });
    return { status: 'failed', error: lastErr.message };
  }

  // ─── Stats ─────────────────────────────────────────────────────────────────

  get stats() {
    return {
      downloaded: this.downloaded,
      failed:     this.failed,
      skipped:    this.skipped,
      total:      this.downloaded + this.failed + this.skipped,
    };
  }

  // ─── Private ───────────────────────────────────────────────────────────────

  async _fetchAndSave(url, filepath) {
    const origin = (() => { try { return new URL(url).origin; } catch { return ''; } })();

    const response = await axios({
      method:       'GET',
      url,
      responseType: 'arraybuffer',
      timeout:      this.timeout,
      maxRedirects: 5,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Accept':     'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        'Referer':    origin,
      },
    });

    const contentType = response.headers['content-type'] || '';
    const data        = Buffer.from(response.data);

    if (!contentType.startsWith('image/') && !contentType.startsWith('application/octet')) {
      throw new Error(`non-image content-type: ${contentType}`);
    }
    if (data.length < MIN_FILE_SIZE) {
      throw new Error(`file too small (${formatBytes(data.length)})`);
    }

    await fs.writeFile(filepath, data);
    return { bytes: data.length };
  }
}

module.exports = Downloader;

/**
 * @typedef {object} DownloadResult
 * @property {'downloaded'|'skipped'|'failed'} status
 * @property {string} [filepath]
 * @property {number} [bytes]
 * @property {string} [error]
 */
