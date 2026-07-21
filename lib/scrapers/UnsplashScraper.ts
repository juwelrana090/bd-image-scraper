import axios from 'axios';
import { sleep } from '@/lib/utils';
import type { ScrapeOptions, ImageRecord } from '@/lib/types';
import { BaseScraper } from '@/lib/scrapers/BaseScraper';

// ─── Unsplash API types ───────────────────────────────────────────────────────

interface UnsplashUrls {
  raw: string;
  full: string;
  regular: string;
  small: string;
  thumb: string;
}

interface UnsplashPhoto {
  id: string;
  description: string | null;
  alt_description: string | null;
  urls: UnsplashUrls;
  links: { html: string };
  user: { name: string };
}

interface UnsplashSearchResponse {
  results: UnsplashPhoto[];
  total: number;
  total_pages: number;
}

const UNSPLASH_API_URL = 'https://api.unsplash.com/search/photos';

/**
 * Unsplash scraper via the official Unsplash API.
 *
 * Setup (5 min):
 * 1. Create application at https://unsplash.com/developers
 * 2. Get your Access Key
 * 3. Set in .env: UNSPLASH_ACCESS_KEY
 *
 * Free tier: 50 requests/hour (5,000 photos/hour).
 */
export class UnsplashScraper extends BaseScraper {
  private readonly _categories: Record<string, string> = {
    people:      'bangladeshi people',
    women:       'bangladeshi women',
    dhaka:       'dhaka bangladesh',
    rural:       'bangladesh rural',
    portrait:    'bangladesh portrait',
    festival:    'bangladesh festival',
    street:      'bangladesh street life',
  };

  constructor() {
    super({ name: 'Unsplash', baseUrl: 'https://unsplash.com' });
  }

  get categories(): Record<string, string> {
    return this._categories;
  }

  async getImageUrls({ category, limit }: ScrapeOptions): Promise<ImageRecord[]> {
    const accessKey = process.env['UNSPLASH_ACCESS_KEY'];

    if (!accessKey) {
      throw new Error(
        'Unsplash requires UNSPLASH_ACCESS_KEY in .env\n' +
        '→ https://unsplash.com/developers'
      );
    }

    const query = this._categories[category] ?? this._categories['people']!;
    const images: ImageRecord[] = [];
    const seen = new Set<string>();

    let page = 1;
    const perPage = Math.min(30, limit); // Unsplash max is 30 per page

    while (images.length < limit) {
      const remaining = limit - images.length;

      try {
        const res = await axios.get<UnsplashSearchResponse>(UNSPLASH_API_URL, {
          headers: {
            Authorization: `Client-ID ${accessKey}`,
            'Accept-Version': 'v1',
          },
          params: {
            query,
            per_page: Math.min(perPage, remaining),
            page,
            orientation: 'squarish',
          },
        });

        const photos = res.data.results ?? [];
        if (photos.length === 0) break;

        for (const photo of photos) {
          if (images.length >= limit) break;

          const imageUrl = photo.urls.regular;
          if (!imageUrl || seen.has(imageUrl)) continue;

          seen.add(imageUrl);

          const title = photo.description || photo.alt_description || `Photo by ${photo.user.name}`;

          images.push({
            url: imageUrl,
            alt: title,
            title,
            source: this.name,
            category,
            pageUrl: photo.links.html,
            scrapedAt: new Date().toISOString(),
          });
        }

        // Check if we should continue pagination
        const totalPages = res.data.total_pages;
        if (page >= totalPages || photos.length < perPage) break;

        page++;
        if (images.length < limit) await sleep(200);
      } catch (error: any) {
        if (error.response?.status === 401) {
          throw new Error(
            'Unsplash API key error (401): Your access key is invalid.\n' +
            'Fix: Get a valid key at https://unsplash.com/developers\n' +
            'and set UNSPLASH_ACCESS_KEY in .env'
          );
        }
        if (error.response?.status === 403) {
          throw new Error(
            'Unsplash API quota exceeded (50 requests/hour limit reached).\n' +
            'Try: --source wikimedia (free, no key needed)'
          );
        }
        throw error;
      }
    }

    return images;
  }
}