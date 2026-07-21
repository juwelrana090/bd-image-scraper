import type { ScrapeOptions, ImageRecord } from '@/lib/types';
import { BaseScraper } from '@/lib/scrapers/BaseScraper';

/**
 * Scraper for BDNews24 — https://bdnews24.com
 */
export class BDNews24Scraper extends BaseScraper {
  private readonly _categories: Record<string, string> = {
    bangladesh:    '/bangladesh',
    sports:        '/sports',
    entertainment: '/entertainment',
    business:      '/economy',
    world:         '/world',
    technology:    '/technology',
    lifestyle:     '/lifestyle',
    health:        '/health',
    face:          '/entertainment',
    headshot:       '/entertainment',
    portrait:       '/entertainment',
    nid:            '/bangladesh',
  };

  constructor() {
    super({ name: 'BDNews24', baseUrl: 'https://bdnews24.com' });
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

      // Skip images whose HTML dimensions reveal they are tiny (trackers / icons)
      const w = parseInt($el.attr('width')  ?? '0', 10);
      const h = parseInt($el.attr('height') ?? '0', 10);
      if ((w > 0 && w < 80) || (h > 0 && h < 80)) continue;

      const candidates = [
        $el.attr('src'),
        $el.attr('data-src'),
        $el.attr('data-original'),
        $el.attr('data-lazy-src'),
      ];

      for (const raw of candidates) {
        const url = this.resolveUrl(raw);
        if (!this.isValidImageUrl(url) || seen.has(url)) continue;

        seen.add(url);
        images.push({
          url,
          alt:       $el.attr('alt') ?? '',
          title:     $el.closest('article,.widget,.card,.item')
                       .find('h2,h3,.title,.headline').first().text().trim(),
          source:    this.name,
          category,
          pageUrl,
          scrapedAt: new Date().toISOString(),
        });
        break; // one valid URL per <img> element
      }
    }

    return images;
  }
}
