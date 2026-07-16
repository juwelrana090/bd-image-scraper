'use strict';

const BaseScraper = require('./BaseScraper');

/**
 * Scraper for Jugantor (jugantor.com)
 * One of the highest-circulation Bengali dailies.
 */
class JugantorScraper extends BaseScraper {
  constructor() {
    super({ name: 'Jugantor', baseUrl: 'https://www.jugantor.com' });

    this._categories = {
      bangladesh:    '/country-news',
      politics:      '/politics',
      sports:        '/sports',
      entertainment: '/entertainment',
      economy:       '/economics',
      technology:    '/it',
      international: '/international',
      islam:         '/islam-life',
    };
  }

  get categories() { return this._categories; }

  async getImageUrls({ category = 'bangladesh', limit = 30 }) {
    const catPath = this._categories[category] ?? this._categories.bangladesh;
    const pageUrl = `${this.baseUrl}${catPath}`;

    const $      = await this.fetchPage(pageUrl);
    const images = [];
    const seen   = new Set();

    const selectors = [
      'figure img',
      'picture img',
      'article img',
      'img[src*="jugantor"]',
      'img[data-src*="jugantor"]',
      '.thumb img',
      '.news-thumb img',
    ];

    for (const sel of selectors) {
      $(sel).each((_, el) => {
        const candidates = [
          $(el).attr('src'),
          $(el).attr('data-src'),
          $(el).attr('data-lazy'),
          $(el).attr('data-original'),
        ];

        for (const raw of candidates) {
          const url = this.resolveUrl(raw);
          if (!url || seen.has(url) || !this.isValidImageUrl(url)) continue;

          seen.add(url);
          images.push({
            url,
            alt:       $(el).attr('alt') || '',
            title:     $(el).closest('article,.card,.news-item').find('h2,h3,h4,.title').first().text().trim(),
            source:    this.name,
            category,
            pageUrl,
            scrapedAt: new Date().toISOString(),
          });

          if (images.length >= limit) return false;
        }
      });
      if (images.length >= limit) break;
    }

    return images.slice(0, limit);
  }
}

module.exports = JugantorScraper;
