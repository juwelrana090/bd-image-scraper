import axios from 'axios';
import { sleep } from '@/lib/utils';
import type { ScrapeOptions, ImageRecord } from '@/lib/types';
import { BaseScraper } from '@/lib/scrapers/BaseScraper';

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

  async getImageUrls(_opts: ScrapeOptions): Promise<ImageRecord[]> {
    throw new Error(
      'Google Custom Search API is permanently closed to new GCP projects (2025).\n' +
      'Use these free alternatives instead:\n' +
      '  node dist/index.js scrape -s openverse   (no key needed)\n' +
      '  node dist/index.js scrape -s pixabay      (free key: pixabay.com/api/docs)\n' +
      '  node dist/index.js scrape -s wikimedia    (no key needed)',
    );
  }
}