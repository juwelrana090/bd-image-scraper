import type { ScrapeOptions, ImageRecord } from '@/lib/types';
import { BaseScraper } from '@/lib/scrapers/BaseScraper';

/**
 * Scraper for Prothom Alo (প্রথম আলো) — https://www.prothomalo.com
 * CDN: assets.prothomalo.com (Cloudinary-style transform URLs)
 */
export class ProthomAloScraper extends BaseScraper {
  private readonly _categories: Record<string, string> = {
    bangladesh:    '/bangladesh',
    politics:      '/politics',
    sports:        '/sports',
    entertainment: '/entertainment',
    technology:    '/technology',
    international: '/international',
    economy:       '/economy',
    education:     '/education',
    opinion:       '/opinion',
    face:          '/entertainment',
    headshot:       '/entertainment',
    portrait:       '/entertainment',
    nid:            '/bangladesh',
  };

  constructor() {
    super({ name: 'Prothom Alo', baseUrl: 'https://www.prothomalo.com' });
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
      'img[src*="prothomalo"]',
      'img[data-src*="prothomalo"]',
      'img[src*="assets."]',
      'img[data-src*="assets."]',
      'article img',
      '.card img',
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
          $el.attr('data-lazy-src'),
          $el.attr('data-original'),
        ];

        for (const raw of candidates) {
          const url = this.resolveUrl(raw);
          if (!this.isValidImageUrl(url) || seen.has(url)) continue;

          // Request higher resolution from Cloudinary-style transform URLs
          const highRes = url
            .replace(/[?&]w=\d+(&|$)/, '$1')
            .replace(/,w_\d+/, ',w_1024')
            .replace(/fit_cover/, 'fit_max');

          seen.add(url);
          images.push({
            url:       highRes,
            alt:       $el.attr('alt') ?? '',
            title:     $el.closest('article, .card, li').find('h2,h3,h4').first().text().trim(),
            source:    this.name,
            category,
            pageUrl,
            scrapedAt: new Date().toISOString(),
          });
          break; // one valid URL per <img> element is enough
        }
      }
    }

    return images;
  }
}
