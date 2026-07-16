// ─── Image / Scraper ────────────────────────────────────────────────────────

export interface ImageRecord {
  url: string;
  alt: string;
  title: string;
  source: string;
  category: string;
  pageUrl: string;
  scrapedAt: string;
}

export interface ScraperConfig {
  name: string;
  baseUrl: string;
  delay?: number;
}

export interface ScrapeOptions {
  category: string;
  limit: number;
}

// ─── Downloader ──────────────────────────────────────────────────────────────

export interface DownloaderOptions {
  outputDir: string;
  timeout?: number;
  retries?: number;
}

/** Discriminated union — narrow with `result.status` */
export type DownloadResult =
  | { status: 'downloaded'; filepath: string; bytes: number }
  | { status: 'skipped';    filepath: string }
  | { status: 'failed';     error: string };

export interface DownloadStats {
  downloaded: number;
  failed: number;
  skipped: number;
  total: number;
}

export type ProgressInfo =
  | { status: 'downloaded'; url: string; filepath: string; bytes: number }
  | { status: 'skipped';    url: string; filepath: string }
  | { status: 'failed';     url: string; error: string };

export type ProgressCallback = (info: ProgressInfo) => void;

// ─── CLI ─────────────────────────────────────────────────────────────────────

export interface ScrapeCommandOptions {
  source: string;
  category: string;
  limit: string;         // CLI values are always strings; parse before use
  output: string;
  concurrency: string;
  delay: string;
  download: boolean;     // false when --no-download is passed
  exportJson: boolean;
  verbose: boolean;
}

export interface PrintHeaderArgs {
  sourceKeys: string[];
  category: string;
  itemLimit: number;
  outputDir: string;
}
