'use strict';

const BaseScraper = require('./BaseScraper');

/**
 * Scraper for The Daily Star
 * CDN: tds-images.thedailystar.net  (Drupal image styles)
 */
class DailyStarScraper extends BaseScraper {
  constructor() {
    super({ name: 'The Daily Star', baseUrl: 'https://www.thedailystar.net' });

    this._categories = {
      bangladesh:    '/bangladesh',
      sports:        '/sports',
      entertainment: '/arts-entertainment',
      business:      '/business',
      world:         '/world',
      health:        '/health',
      technology:    '/news/tech-startup',
      youth:         '/youth',
      opinion:       '/opinion',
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
      'img[src*="tds-images"]',
      'img[data-src*="tds-images"]',
      'img[src*="thedailystar"]',
      '.thumbnail img',
      'figure img',
      'article img',
      '.field-items img',
      '.views-row img',
    ];

    for (const sel of selectors) {
      $(sel).each((_, el) => {
        const candidates = [
          $(el).attr('src'),
          $(el).attr('data-src'),
          $(el).attr('data-lazy'),
        ];

        for (const raw of candidates) {
          const url = this.resolveUrl(raw);
          if (!url || seen.has(url) || !this.isValidImageUrl(url)) continue;

          // Drupal image styles: prefer 'large' over 'thumbnail'/'small'
          const finalUrl = url.replace(
            /\/styles\/(thumbnail|small|medium)\d*\//,
            '/styles/large/',
          );

          seen.add(url);
          images.push({
            url:       finalUrl,
            alt:       $(el).attr('alt') || '',
            title:     $(el).closest('article,.views-row,.node,.card').find('h2,h3,.node-title,.title').first().text().trim(),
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

module.exports = DailyStarScraper;
