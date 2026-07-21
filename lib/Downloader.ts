import axios                                      from 'axios';
import fs                                         from 'fs-extra';
import path                                       from 'path';
import type {
  ImageRecord,
  DownloaderOptions,
  DownloadResult,
  DownloadStats,
  ProgressCallback,
  ProgressInfo,
} from '@/lib/types';
import { getExtFromUrl, hashUrl, sanitizeFilename, formatBytes } from '@/lib/utils';

/** Skip files smaller than this — almost certainly trackers or error pages */
const MIN_FILE_SIZE = 2_048; // 2 KB

export class Downloader {
  private readonly outputDir: string;
  private readonly timeout:   number;
  private readonly retries:   number;

  private _downloaded = 0;
  private _failed     = 0;
  private _skipped    = 0;

  constructor({ outputDir, timeout = 15_000, retries = 2 }: DownloaderOptions) {
    this.outputDir = outputDir;
    this.timeout   = timeout;
    this.retries   = retries;
  }

  // ─── Public API ────────────────────────────────────────────────────────────

  /**
   * Download a single image.
   *
   * Output path: `<outputDir>/<source>/<category>/<urlHash>_<title>.<ext>`
   *
   * Re-runs are safe: existing files are skipped without re-downloading.
   */
  async download(
    imageData: ImageRecord,
    onProgress?: ProgressCallback,
  ): Promise<DownloadResult> {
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
      this._skipped++;
      const info: ProgressInfo = { status: 'skipped', url, filepath };
      onProgress?.(info);
      return { status: 'skipped', filepath };
    }

    // ── Attempt download with retries ─────────────────────────────────────────
    let lastErr = new Error('Unknown error');

    for (let attempt = 0; attempt <= this.retries; attempt++) {
      try {
        const { bytes } = await this._fetchAndSave(url, filepath);
        this._downloaded++;
        const info: ProgressInfo = { status: 'downloaded', url, filepath, bytes };
        onProgress?.(info);
        return { status: 'downloaded', filepath, bytes };
      } catch (err) {
        lastErr = err instanceof Error ? err : new Error(String(err));
        await fs.remove(filepath).catch(() => undefined);
        if (attempt < this.retries) {
          await new Promise<void>((r) => setTimeout(r, 800 * (attempt + 1)));
        }
      }
    }

    this._failed++;
    const info: ProgressInfo = { status: 'failed', url, error: lastErr.message };
    onProgress?.(info);
    return { status: 'failed', error: lastErr.message };
  }

  // ─── Stats ─────────────────────────────────────────────────────────────────

  get stats(): DownloadStats {
    return {
      downloaded: this._downloaded,
      failed:     this._failed,
      skipped:    this._skipped,
      total:      this._downloaded + this._failed + this._skipped,
    };
  }

  // ─── Private ───────────────────────────────────────────────────────────────

  private async _fetchAndSave(
    url: string,
    filepath: string,
  ): Promise<{ bytes: number }> {
    const origin = (() => {
      try { return new URL(url).origin; }
      catch { return ''; }
    })();

    const response = await axios<ArrayBuffer>({
      method:       'GET',
      url,
      responseType: 'arraybuffer',
      timeout:      this.timeout,
      maxRedirects: 5,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept:       'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        Referer:      origin,
      },
    });

    const contentType = (response.headers['content-type'] as string | undefined) ?? '';
    const data        = Buffer.from(response.data);

    if (
      !contentType.startsWith('image/') &&
      !contentType.startsWith('application/octet')
    ) {
      throw new Error(`non-image content-type: ${contentType}`);
    }

    if (data.length < MIN_FILE_SIZE) {
      throw new Error(`file too small (${formatBytes(data.length)})`);
    }

    await fs.writeFile(filepath, data);
    return { bytes: data.length };
  }
}
