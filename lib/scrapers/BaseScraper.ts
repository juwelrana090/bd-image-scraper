import axios, { AxiosInstance } from 'axios';
import { load } from 'cheerio';
import type { ScraperConfig, ScrapeOptions, ImageRecord } from '@/lib/types';

type CheerioRoot = ReturnType<typeof load>;

/**
 * Abstract base class for all BD site scrapers.
 *
 * Provides a shared Axios instance, URL resolution helpers, and an
 * image-quality heuristic filter. Subclasses only need to implement
 * `get categories()` and `getImageUrls()`.
 */
export abstract class BaseScraper {
  readonly name: string;
  readonly baseUrl: string;
  readonly delay: number;

  protected readonly http: AxiosInstance;

  constructor({ name, baseUrl, delay = 1500 }: ScraperConfig) {
    this.name    = name;
    this.baseUrl = baseUrl;
    this.delay   = delay;

    this.http = axios.create({
      timeout:      20_000,
      maxRedirects: 5,
      headers: {
        'User-Agent':
          process.env['USER_AGENT'] ??
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) ' +
          'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        Accept:
          'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'bn-BD,bn;q=0.9,en-US;q=0.8,en;q=0.7',
        'Accept-Encoding': 'gzip, deflate, br',
        Connection:        'keep-alive',
        'Upgrade-Insecure-Requests': '1',
      },
      ...this._buildProxyConfig(),
    });
  }

  // ─── HTTP ──────────────────────────────────────────────────────────────────

  /** Fetch a page and return a Cheerio root ready to query */
  protected async fetchPage(url: string): Promise<CheerioRoot> {
    const res = await this.http.get<string>(url);
    return load(res.data);
  }

  // ─── URL helpers ───────────────────────────────────────────────────────────

  /**
   * Convert a possibly-relative `src` attribute to an absolute URL.
   * Returns `null` for data URIs or unparseable values.
   */
  protected resolveUrl(src: string | null | undefined): string | null {
    if (!src) return null;
    const s = src.trim();
    if (s.startsWith('data:')) return null;
    if (s.startsWith('//'))    return 'https:' + s;
    if (s.startsWith('/'))     return this.baseUrl + s;
    if (/^https?:/.test(s))    return s;
    return null;
  }

  /**
   * Type guard: is this URL likely a real editorial content image?
   * Rejects logos, icons, tracking pixels, ad banners, and placeholders.
   */
  protected isValidImageUrl(url: string | null | undefined): url is string {
    if (!url) return false;
    const low = url.toLowerCase();
    const noiseWords = [
      'logo', 'icon', 'favicon', 'sprite', 'spacer',
      'blank', 'pixel', 'tracking', 'analytics', '/ads/',
      'banner', 'ad.', 'placeholder',
    ];
    if (noiseWords.some((n) => low.includes(n))) return false;
    const hasImgExt = /\.(jpe?g|png|gif|webp|bmp)(\?|$)/i.test(url);
    const isCdn     = /(assets\.|images\.|cdn\.|media\.|static\.|img\.)/.test(low);
    return hasImgExt || isCdn;
  }

  // ─── Abstract interface ────────────────────────────────────────────────────

  /** Scrape image metadata from this site's category listing page */
  abstract getImageUrls(opts: ScrapeOptions): Promise<ImageRecord[]>;

  /** Map of category slug → URL path for this site */
  abstract get categories(): Record<string, string>;

  // ─── Private ───────────────────────────────────────────────────────────────

  private _buildProxyConfig(): Record<string, unknown> {
    const raw = process.env['HTTP_PROXY'];
    if (!raw) return {};
    try {
      const u = new URL(raw);
      return {
        proxy: {
          protocol: u.protocol.replace(':', ''),
          host:     u.hostname,
          port:     parseInt(u.port || '8080', 10),
        },
      };
    } catch {
      return {};
    }
  }
}
