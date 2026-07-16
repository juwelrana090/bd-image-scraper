import axios from 'axios';
import { sleep } from './utils';
import type { ScrapeOptions, ImageRecord } from './types';
import { BaseScraper } from './BaseScraper';

// ─── Wikimedia Commons API types ───────────────────────────────────────────────

interface WikiImageInfo {
  url: string;
  thumburl?: string;
  width: number;
  height: number;
  size: number;
}

interface WikiPage {
  title: string;
  imageinfo?: WikiImageInfo[];
}

interface WikiResponse {
  query?: { pages: Record<string, WikiPage> };
  continue?: { gsroffset?: number };
}

const WIKI_API_URL = 'https://commons.wikimedia.org/w/api.php';

/**
 * Wikimedia Commons scraper (FREE — no API key required).
 * Searches for images from Bangladeshi culture, people, and events.
 */
export class WikimediaScraper extends BaseScraper {
  private readonly _categories: Record<string, string> = {
    people:      'bangladeshi people portrait',
    women:       'bangladeshi women',
    rural:       'rural Bangladesh village life',
    dhaka:       'Dhaka street people',
    festival:    'Bangladesh festival celebration',
    traditional: 'Bangladesh traditional dress',
    workers:     'Bangladesh workers',
    children:    'children Bangladesh',
  };

  constructor() {
    super({ name: 'Wikimedia Commons', baseUrl: 'https://commons.wikimedia.org' });
  }

  get categories(): Record<string, string> {
    return this._categories;
  }

  async getImageUrls({ category, limit }: ScrapeOptions): Promise<ImageRecord[]> {
    const query = this._categories[category] ?? this._categories['people']!;
    const images: ImageRecord[] = [];
    const seen = new Set<string>();

    let offset = 0;

    while (images.length < limit) {
      const remaining = limit - images.length;

      const res = await axios.get<WikiResponse>(WIKI_API_URL, {
        headers: {
          'User-Agent': 'BDImageScraper/2.0.0 (https://github.com/yourusername/bd-image-scraper; contact@yourdomain.com) - Educational/Personal use only',
        },
        params: {
          action: 'query',
          generator: 'search',
          gsrsearch: query,
          gsrnamespace: 6, // File: namespace
          gsrlimit: Math.min(50, remaining),
          gsroffset: offset,
          prop: 'imageinfo',
          iiprop: 'url|dimensions|size',
          iiurlwidth: 800,
          format: 'json',
          origin: '*',
        },
      });

      const pages = res.data.query?.pages ?? {};

      for (const page of Object.values(pages)) {
        if (images.length >= limit) break;

        const info = page.imageinfo?.[0];
        if (!info) continue;

        // Apply filtering rules
        if (info.width < 300) continue;
        if (info.size < 10_000) continue; // 10 KB minimum
        if (!/\.(jpe?g|png)$/i.test(info.url)) continue;
        if (seen.has(info.url)) continue;

        seen.add(info.url);

        // Extract title from page title (remove "File:" prefix)
        const title = page.title.replace(/^File:/, '').replace(/\.(jpg|jpeg|png)$/i, '');

        images.push({
          url: info.url,
          alt: title,
          title,
          source: this.name,
          category,
          pageUrl: `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title)}`,
          scrapedAt: new Date().toISOString(),
        });
      }

      // Check if we should continue pagination
      const continueOffset = res.data.continue?.gsroffset;
      if (!continueOffset) break;

      offset = continueOffset;
      if (images.length < limit) await sleep(200);
    }

    return images;
  }
}