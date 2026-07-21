import type { ScrapeOptions, ImageRecord } from '@/lib/types';
import { BaseScraper } from '@/lib/scrapers/BaseScraper';

/**
 * Scraper for Bangla Tribune — https://www.banglatribune.com
 */
export class BanglaTribuneScraper extends BaseScraper {
  private readonly _categories: Record<string, string> = {
    bangladesh:    '/country',
    politics:      '/politics',
    sports:        '/sports',
    entertainment: '/entertainment',
    economy:       '/economy',
    technology:    '/technology',
    international: '/world',
    education:     '/education',
    face:          '/entertainment',
    headshot:       '/entertainment',
    portrait:       '/entertainment',
    nid:            '/country',
  };

  constructor() {
    super({ name: 'Bangla Tribune', baseUrl: 'https://www.banglatribune.com' });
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

    const $imgs = $('img');
    for (let i = 0; i < $imgs.length; i++) {
      if (images.length >= limit) break;
      const $el = $imgs.eq(i);

      const candidates = [
        $el.attr('src'),
        $el.attr('data-src'),
        $el.attr('data-lazy-src'),
        $el.attr('data-original'),
      ];

      for (const raw of candidates) {
        const url = this.resolveUrl(raw);
        if (!this.isValidImageUrl(url) || seen.has(url)) continue;

        seen.add(url);
        images.push({
          url,
          alt:       $el.attr('alt') ?? '',
          title:     $el.closest('article,.card,.news-block')
                       .find('h2,h3,.headline,.title').first().text().trim(),
          source:    this.name,
          category,
          pageUrl,
          scrapedAt: new Date().toISOString(),
        });
        break;
      }
    }

    return images;
  }
}
