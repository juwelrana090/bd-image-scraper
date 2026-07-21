import axios from 'axios';
import { sleep } from '@/lib/utils';
import type { ScrapeOptions, ImageRecord } from '@/lib/types';
import { BaseScraper } from '@/lib/scrapers/BaseScraper';

// ─── Pexels API types ─────────────────────────────────────────────────────────

interface PexelsSrc {
  original: string;
  large2x: string;
  large: string;
  medium: string;
  small: string;
}

interface PexelsPhoto {
  id: number;
  url: string;
  photographer: string;
  alt: string;
  src: PexelsSrc;
}

interface PexelsResponse {
  photos: PexelsPhoto[];
  total_results: number;
  next_page?: string;
}

const PEXELS_API_URL = 'https://api.pexels.com/v1/search';

/**
 * Pexels scraper via the official Pexels API.
 *
 * Setup (2 min):
 * 1. Get free API key at https://www.pexels.com/api/
 * 2. Set in .env: PEXELS_API_KEY
 *
 * Free tier: 200 requests/day (no limit on photos per request).
 */
export class PexelsScraper extends BaseScraper {
  private readonly _categories: Record<string, string> = {
    people:      'bangladeshi people',
    women:       'bangladeshi women',
    men:         'bangladeshi men',
    rural:       'bangladesh village',
    dhaka:       'dhaka bangladesh',
    festival:    'bangladesh festival',
    traditional: 'bangladesh traditional',
    workers:     'bangladesh workers',
  };

  constructor() {
    super({ name: 'Pexels', baseUrl: 'https://www.pexels.com' });
  }

  get categories(): Record<string, string> {
    return this._categories;
  }

  async getImageUrls({ category, limit }: ScrapeOptions): Promise<ImageRecord[]> {
    const apiKey = process.env['PEXELS_API_KEY'];

    if (!apiKey) {
      throw new Error(
        'Pexels requires PEXELS_API_KEY in .env\n' +
        '→ https://www.pexels.com/api/'
      );
    }

    const query = this._categories[category] ?? this._categories['people']!;
    const images: ImageRecord[] = [];
    const seen = new Set<string>();

    let page = 1;
    const perPage = Math.min(80, limit); // Pexels max is 80 per page

    while (images.length < limit) {
      const remaining = limit - images.length;

      try {
        const res = await axios.get<PexelsResponse>(PEXELS_API_URL, {
          headers: {
            Authorization: apiKey,
          },
          params: {
            query,
            per_page: Math.min(perPage, remaining),
            page,
          },
        });

        const photos = res.data.photos ?? [];
        if (photos.length === 0) break;

        for (const photo of photos) {
          if (images.length >= limit) break;

          const imageUrl = photo.src.large;
          if (!imageUrl || seen.has(imageUrl)) continue;

          seen.add(imageUrl);

          images.push({
            url: imageUrl,
            alt: photo.alt || photo.photographer,
            title: `${photo.photographer} - ${photo.alt || 'Untitled'}`,
            source: this.name,
            category,
            pageUrl: photo.url,
            scrapedAt: new Date().toISOString(),
          });
        }

        // Check if we should continue pagination
        if (!res.data.next_page || photos.length < perPage) break;

        page++;
        if (images.length < limit) await sleep(200);
      } catch (error: any) {
        if (error.response?.status === 401) {
          throw new Error(
            'Pexels API key error (401): Your API key is invalid.\n' +
            'Fix: Get a valid key at https://www.pexels.com/api/\n' +
            'and set PEXELS_API_KEY in .env'
          );
        }
        if (error.response?.status === 429) {
          throw new Error(
            'Pexels API quota exceeded (200 requests/day limit reached).\n' +
            'Try: --source wikimedia (free, no key needed)'
          );
        }
        throw error;
      }
    }

    return images;
  }
}