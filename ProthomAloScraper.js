'use strict';

const BaseScraper = require('./BaseScraper');

/**
 * Scraper for Prothom Alo (প্রথম আলো)
 * CDN: assets.prothomalo.com  (Cloudinary-style URLs)
 */
class ProthomAloScraper extends BaseScraper {
  constructor() {
    super({ name: 'Prothom Alo', baseUrl: 'https://www.prothomalo.com' });

    this._categories = {
      bangladesh:    '/bangladesh',
      politics:      '/politics',
      sports:        '/sports',
      entertainment: '/entertainment',
      technology:    '/technology',
      international: '/international',
      economy:       '/economy',
      education:     '/education',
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

    // Ordered from most-specific to most-generic to prefer editorial images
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

    for (const sel of selectors) {
      $(sel).each((_, el) => {
        const candidates = [
          $(el).attr('src'),
          $(el).attr('data-src'),
          $(el).attr('data-lazy-src'),
          $(el).attr('data-original'),
        ];

        for (const raw of candidates) {
          const url = this.resolveUrl(raw);
          if (!url || seen.has(url) || !this.isValidImageUrl(url)) continue;

          // Request a larger size from Cloudinary-style transform URLs
          const highRes = url
            .replace(/[?&]w=\d+(&|$)/, '$1')
            .replace(/,w_\d+/, ',w_1024')
            .replace(/fit_cover/, 'fit_max');

          seen.add(url);
          images.push({
            url:       highRes,
            alt:       $(el).attr('alt') || '',
            title:     $(el).closest('article, .card, li').find('h2,h3,h4').first().text().trim(),
            source:    this.name,
            category,
            pageUrl,
            scrapedAt: new Date().toISOString(),
          });

          if (images.length >= limit) return false; // break .each
        }
      });
      if (images.length >= limit) break;
    }

    return images.slice(0, limit);
  }
}

module.exports = ProthomAloScraper;
