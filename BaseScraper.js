'use strict';

const axios   = require('axios');
const cheerio = require('cheerio');
const { sleep } = require('../utils');

/**
 * Abstract base class for all BD site scrapers.
 * Provides a configured Axios instance, URL helpers, and image-quality filters.
 */
class BaseScraper {
  /**
   * @param {object} cfg
   * @param {string} cfg.name     Human-readable site name
   * @param {string} cfg.baseUrl  Root URL with no trailing slash
   * @param {number} [cfg.delay]  Milliseconds to wait between requests (default 1500)
   */
  constructor({ name, baseUrl, delay = 1500 }) {
    this.name    = name;
    this.baseUrl = baseUrl;
    this.delay   = delay;

    this.http = axios.create({
      timeout:      20_000,
      maxRedirects: 5,
      headers: {
        'User-Agent': process.env.USER_AGENT ||
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) ' +
          'AppleWebKit/537.36 (KHTML, like Gecko) ' +
          'Chrome/122.0.0.0 Safari/537.36',
        'Accept':          'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'bn-BD,bn;q=0.9,en-US;q=0.8,en;q=0.7',
        'Accept-Encoding': 'gzip, deflate, br',
        'Connection':      'keep-alive',
        'Upgrade-Insecure-Requests': '1',
      },
      ...(process.env.HTTP_PROXY
        ? { proxy: { protocol: 'http', host: process.env.HTTP_PROXY } }
        : {}),
    });
  }

  // ─── HTTP helpers ──────────────────────────────────────────────────────────

  /** Fetch a page and return a loaded Cheerio instance */
  async fetchPage(url) {
    const res = await this.http.get(url);
    return cheerio.load(res.data);
  }

  // ─── URL helpers ───────────────────────────────────────────────────────────

  /**
   * Convert a possibly-relative `src` to an absolute URL.
   * Returns `null` for data URIs or unparseable values.
   */
  resolveUrl(src) {
    if (!src) return null;
    const s = src.trim();
    if (s.startsWith('data:')) return null;
    if (s.startsWith('//'))    return 'https:' + s;
    if (s.startsWith('/'))     return this.baseUrl + s;
    if (/^https?:/.test(s))    return s;
    return null;
  }

  /**
   * Heuristic: is this URL likely a real editorial/content image
   * rather than a logo, icon, tracker, or ad pixel?
   */
  isValidImageUrl(url) {
    if (!url) return false;
    const low = url.toLowerCase();
    const noise = [
      'logo', 'icon', 'favicon', 'sprite', 'spacer',
      'blank', 'pixel', 'tracking', 'analytics', '/ads/',
      'banner', 'ad.', 'placeholder',
    ];
    if (noise.some((n) => low.includes(n))) return false;
    const hasExt = /\.(jpe?g|png|gif|webp|bmp)(\?|$)/i.test(url);
    const isCdn  = /(assets\.|images\.|cdn\.|media\.|static\.|img\.)/.test(low);
    return hasExt || isCdn;
  }

  // ─── Abstract ─────────────────────────────────────────────────────────────

  /**
   * Scrape image metadata from the category listing page.
   * Must be overridden by each subclass.
   *
   * @param {object} opts
   * @param {string} opts.category  Category slug key
   * @param {number} opts.limit     Max images to return
   * @returns {Promise<ImageRecord[]>}
   */
  // eslint-disable-next-line no-unused-vars
  async getImageUrls({ category, limit }) {
    throw new Error(`${this.name}: getImageUrls() is not implemented`);
  }

  /** Category slug → URL path map. Override in subclasses. */
  get categories() { return {}; }

  sleep(ms) { return sleep(ms); }
}

module.exports = BaseScraper;

/**
 * @typedef {object} ImageRecord
 * @property {string} url
 * @property {string} alt
 * @property {string} title
 * @property {string} source
 * @property {string} category
 * @property {string} pageUrl
 * @property {string} scrapedAt
 */
