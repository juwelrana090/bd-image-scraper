'use strict';

const BaseScraper = require('./BaseScraper');

/**
 * Scraper for BDNews24 (bdnews24.com)
 */
class BDNews24Scraper extends BaseScraper {
  constructor() {
    super({ name: 'BDNews24', baseUrl: 'https://bdnews24.com' });

    this._categories = {
      bangladesh:    '/bangladesh',
      sports:        '/sports',
      entertainment: '/entertainment',
      business:      '/economy',
      world:         '/world',
      technology:    '/technology',
      lifestyle:     '/lifestyle',
      health:        '/health',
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
        $(el).attr('data-original'),
        $(el).attr('data-lazy-src'),
      ].filter(Boolean);

      for (const raw of candidates) {
        const url = this.resolveUrl(raw);
        if (!url || seen.has(url) || !this.isValidImageUrl(url)) continue;

        // Skip images whose HTML dimensions reveal they're tiny (trackers/icons)
        const w = parseInt($(el).attr('width')  || '0', 10);
        const h = parseInt($(el).attr('height') || '0', 10);
        if ((w > 0 && w < 80) || (h > 0 && h < 80)) continue;

        seen.add(url);
        images.push({
          url,
          alt:       $(el).attr('alt') || '',
          title:     $(el).closest('article,.widget,.card,.item').find('h2,h3,.title,.headline').first().text().trim(),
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

module.exports = BDNews24Scraper;
