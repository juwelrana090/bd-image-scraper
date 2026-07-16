import axios from 'axios';
import { sleep } from './utils';
import type { ScrapeOptions, ImageRecord } from './types';
import { BaseScraper } from './BaseScraper';

// ─── SerpAPI types ───────────────────────────────────────────────────────────────

interface SerpApiImageResult {
  original: string;
  title: string;
  source: string;
  thumbnail: string;
  original_width: number;
  original_height: number;
}

interface SerpApiResponse {
  images_results?: SerpApiImageResult[];
  error?: string;
}

const SERPAPI_URL = 'https://serpapi.com/search.json';

/**
 * Google Images scraper via SerpAPI (free tier: 100 searches/month).
 *
 * Setup (2 min):
 * 1. Get free API key at https://serpapi.com (100 searches/month free)
 * 2. Set in .env: SERPAPI_KEY
 *
 * This bypasses the deprecated Google Custom Search JSON API which is
 * permanently closed to new GCP projects as of 2025.
 */
export class GoogleImagesScraper extends BaseScraper {
  private readonly _categories: Record<string, string> = {
    people: 'bangladeshi people',
    women: 'bangladeshi women portraits',
    men: 'bangladeshi men portraits',
    youth: 'bangladesh youth children',
    rural: 'bangladesh rural village people',
    urban: 'dhaka city bangladesh crowd',
    festival: 'bangladesh eid festival celebration',
    traditional: 'bangladesh traditional dress saree',
    workers: 'bangladesh garment factory workers',
    rickshaw: 'bangladesh rickshaw street life',
  };

  constructor() {
    super({ name: 'Google Images', baseUrl: 'https://images.google.com' });
  }

  get categories(): Record<string, string> {
    return this._categories;
  }

  async getImageUrls({ category, limit }: ScrapeOptions): Promise<ImageRecord[]> {
    const apiKey = process.env['SERPAPI_KEY'];

    if (!apiKey) {
      throw new Error(
        'SerpAPI requires SERPAPI_KEY in .env\n' +
        '→ Free signup: https://serpapi.com (100 free searches/month)'
      );
    }

    const query = this._categories[category] ?? this._categories['people']!;
    const images: ImageRecord[] = [];
    const seen = new Set<string>();

    // SerpAPI returns up to 100 results per page
    let page = 0;

    while (images.length < limit) {
      const remaining = limit - images.length;

      try {
        const res = await axios.get<SerpApiResponse>(SERPAPI_URL, {
          params: {
            engine: 'google_images',
            q: query,
            api_key: apiKey,
            num: Math.min(100, remaining),
            ijn: page,
          },
        });

        // Check for API errors
        if (res.data.error) {
          throw new Error(`SerpAPI error: ${res.data.error}`);
        }

        const results = res.data.images_results ?? [];
        if (results.length === 0) break;

        for (const result of results) {
          if (images.length >= limit) break;

          const imageUrl = result.original;
          if (!imageUrl || seen.has(imageUrl)) continue;

          // Apply quality filter
          if (result.original_width < 200) continue;

          seen.add(imageUrl);

          images.push({
            url: imageUrl,
            alt: result.title,
            title: result.title,
            source: this.name,
            category,
            pageUrl: result.source,
            scrapedAt: new Date().toISOString(),
          });
        }

        // If we got fewer results than requested, we're likely out of results
        if (results.length < Math.min(100, remaining)) break;

        page++;
        if (images.length < limit) await sleep(300);
      } catch (error: any) {
        if (error.response?.status === 401) {
          throw new Error(
            'SerpAPI key error (401): Your API key is invalid.\n' +
            'Fix: Get a valid key at https://serpapi.com\n' +
            'and set SERPAPI_KEY in .env'
          );
        }
        if (error.response?.status === 429) {
          throw new Error(
            'SerpAPI quota exceeded (100 searches/month free limit reached).\n' +
            'Try: --source wikimedia (free, no key needed)'
          );
        }
        throw error;
      }
    }

    return images;
  }
}