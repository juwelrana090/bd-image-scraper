import type { ScrapeOptions, ImageRecord } from '@/lib/types';
import { BaseScraper } from '@/lib/scrapers/BaseScraper';

/**
 * Scraper for Jugantor (যুগান্তর) — https://www.jugantor.com
 * One of the highest-circulation Bengali dailies.
 */
export class JugantorScraper extends BaseScraper {
  private readonly _categories: Record<string, string> = {
    bangladesh:    '/country-news',
    politics:      '/politics',
    sports:        '/sports',
    entertainment: '/entertainment',
    economy:       '/economics',
    technology:    '/it',
    international: '/international',
    islam:         '/islam-life',
    face:          '/entertainment',
    headshot:       '/entertainment',
    portrait:       '/entertainment',
    nid:            '/country-news',
  };

  constructor() {
    super({ name: 'Jugantor', baseUrl: 'https://www.jugantor.com' });
  }

  get categories(): Record<string, string> {
    return this._categories;
  }

  async getImageUrls({ category, limit }: ScrapeOptions): Promise<ImageRecord[]> {
    const catPath = this._categories[category] ?? this._categories['bangladesh']!;
    const pageUrl = `${this.baseUrl}${catPath}`;

    const $      = await this.fetchPage(pageUrl);
    const images: ImageRecord[] = [];
    const seen   = new Set<string>();

    const selectors = [
      'figure img',
      'picture img',
      'article img',
      'img[src*="jugantor"]',
      'img[data-src*="jugantor"]',
      '.thumb img',
      '.news-thumb img',
    ];

    outer:
    for (const sel of selectors) {
      const $imgs = $(sel);
      for (let i = 0; i < $imgs.length; i++) {
        if (images.length >= limit) break outer;
        const $el = $imgs.eq(i);

        const candidates = [
          $el.attr('src'),
          $el.attr('data-src'),
          $el.attr('data-lazy'),
          $el.attr('data-original'),
        ];

        for (const raw of candidates) {
          const url = this.resolveUrl(raw);
          if (!this.isValidImageUrl(url) || seen.has(url)) continue;

          seen.add(url);
          images.push({
            url,
            alt:       $el.attr('alt') ?? '',
            title:     $el.closest('article,.card,.news-item')
                         .find('h2,h3,h4,.title').first().text().trim(),
            source:    this.name,
            category,
            pageUrl,
            scrapedAt: new Date().toISOString(),
          });
          break;
        }
      }
    }

    return images;
  }
}
