import type { ScrapeOptions, ImageRecord } from '@/lib/types';
import { BaseScraper } from '@/lib/scrapers/BaseScraper';

/**
 * Scraper for The Daily Star — https://www.thedailystar.net
 * CDN: tds-images.thedailystar.net (Drupal image styles)
 */
export class DailyStarScraper extends BaseScraper {
  private readonly _categories: Record<string, string> = {
    bangladesh:    '/bangladesh',
    sports:        '/sports',
    entertainment: '/arts-entertainment',
    business:      '/business',
    world:         '/world',
    health:        '/health',
    technology:    '/news/tech-startup',
    youth:         '/youth',
    opinion:       '/opinion',
    face:          '/arts-entertainment',
    headshot:       '/arts-entertainment',
    portrait:       '/arts-entertainment',
    nid:            '/bangladesh',
  };

  constructor() {
    super({ name: 'The Daily Star', baseUrl: 'https://www.thedailystar.net' });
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
      'img[src*="tds-images"]',
      'img[data-src*="tds-images"]',
      'img[src*="thedailystar"]',
      '.thumbnail img',
      'figure img',
      'article img',
      '.field-items img',
      '.views-row img',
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
        ];

        for (const raw of candidates) {
          const url = this.resolveUrl(raw);
          if (!this.isValidImageUrl(url) || seen.has(url)) continue;

          // Drupal image styles: prefer 'large' over 'thumbnail' / 'small'
          const finalUrl = url.replace(
            /\/styles\/(thumbnail|small|medium)\d*\//,
            '/styles/large/',
          );

          seen.add(url);
          images.push({
            url:       finalUrl,
            alt:       $el.attr('alt') ?? '',
            title:     $el.closest('article,.views-row,.node,.card')
                         .find('h2,h3,.node-title,.title').first().text().trim(),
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
