'use strict';

const BaseScraper = require('./BaseScraper');

/**
 * Scraper for Bangla Tribune (banglatribune.com)
 */
class BanglaTribuneScraper extends BaseScraper {
  constructor() {
    super({ name: 'Bangla Tribune', baseUrl: 'https://www.banglatribune.com' });

    this._categories = {
      bangladesh:    '/country',
      politics:      '/politics',
      sports:        '/sports',
      entertainment: '/entertainment',
      economy:       '/economy',
      technology:    '/technology',
      international: '/world',
      education:     '/education',
    };
  }

  get categories() { return this._categories; }

  async getImageUrls({ category = 'bangladesh', limit = 30 }) {
    const catPath = this._categories[category] ?? this._categories.bangladesh;
    const pageUrl = `${this.baseUrl}${catPath}`;

    const $      = await this.fetchPage(pageUrl);
    const images = [];
    const seen   = new Set();

    $('img').each((_, el) => {
      const candidates = [
        $(el).attr('src'),
        $(el).attr('data-src'),
        $(el).attr('data-lazy-src'),
        $(el).attr('data-original'),
      ].filter(Boolean);

      for (const raw of candidates) {
        const url = this.resolveUrl(raw);
        if (!url || seen.has(url) || !this.isValidImageUrl(url)) continue;

        seen.add(url);
        images.push({
          url,
          alt:       $(el).attr('alt') || '',
          title:     $(el).closest('article,.card,.news-block').find('h2,h3,.headline,.title').first().text().trim(),
          source:    this.name,
          category,
          pageUrl,
          scrapedAt: new Date().toISOString(),
        });

        if (images.length >= limit) return false;
      }
    });

    return images.slice(0, limit);
  }
}

module.exports = BanglaTribuneScraper;
