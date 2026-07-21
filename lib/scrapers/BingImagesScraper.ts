import axios from 'axios';
import { load } from 'cheerio';
import { sleep } from '@/lib/utils';
import type { ScrapeOptions, ImageRecord } from '@/lib/types';
import { BaseScraper } from '@/lib/scrapers/BaseScraper';

interface BingImageData {
  murl: string;   // original image URL
  purl: string;   // page URL
  t:    string;   // title
}

export class BingImagesScraper extends BaseScraper {
  private readonly _categories: Record<string, string> = {
    people:      'bangladeshi people',
    women:       'bangladeshi women',
    men:         'bangladeshi men',
    face:        'bangladeshi person portrait face',
    headshot:    'bangladesh portrait headshot',
    nid:         'bangladeshi person id photo portrait',
    portrait:    'bangladesh portrait person',
    rural:       'bangladesh village people',
    dhaka:       'dhaka bangladesh people',
    festival:    'bangladesh eid festival people',
    traditional: 'bangladesh traditional dress people',
    workers:     'bangladesh workers',
    children:    'bangladesh children',
  };

  constructor() {
    super({ name: 'Bing Images', baseUrl: 'https://www.bing.com' });
  }

  get categories(): Record<string, string> { return this._categories; }

  async getImageUrls({ category, limit }: ScrapeOptions): Promise<ImageRecord[]> {
    const query  = this._categories[category] ?? this._categories['people']!;
    const images: ImageRecord[] = [];
    const seen   = new Set<string>();
    let   first  = 0;
    const PER_PAGE = 35;

    while (images.length < limit) {
      let res;
      try {
        res = await axios.get('https://www.bing.com/images/search', {
          params: {
            q:     query,
            form:  'HDRSC2',
            first: first,
            count: PER_PAGE,
            adlt:  'off',
          },
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) ' +
              'AppleWebKit/537.36 (KHTML, like Gecko) ' +
              'Chrome/122.0.0.0 Safari/537.36',
            'Accept':          'text/html,application/xhtml+xml',
            'Accept-Language': 'en-US,en;q=0.9',
            'Referer':         'https://www.bing.com/',
          },
          timeout: 20_000,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new Error(`Bing Images failed: ${msg}`);
      }

      const $     = load(res.data);
      const found: string[] = [];

      // Method 1: .iusc elements with JSON m attribute
      $('.iusc').each((_, el) => {
        if (images.length + found.length >= limit) return false;
        const m = $(el).attr('m');
        if (!m) return;
        try {
          const data: BingImageData = JSON.parse(m);
          const url = data.murl;
          if (!url || seen.has(url) || !this.isValidImageUrl(url)) return;
          seen.add(url);
          found.push(url);
          images.push({
            url,
            alt:       data.t || query,
            title:     data.t || query,
            source:    this.name,
            category,
            pageUrl:   data.purl || `https://www.bing.com/images/search?q=${encodeURIComponent(query)}`,
            scrapedAt: new Date().toISOString(),
          });
        } catch { /* skip malformed JSON */ }
      });

      // Method 2: fallback — parse murl from raw HTML if Method 1 found nothing
      if (found.length === 0) {
        const murlMatches = res.data.match(/"murl":"(https?:\/\/[^"]+)"/g) ?? [];
        for (const match of murlMatches) {
          if (images.length >= limit) break;
          const url = match.replace(/"murl":"/, '').replace(/"$/, '');
          if (!url || seen.has(url) || !this.isValidImageUrl(url)) continue;
          seen.add(url);
          images.push({
            url,
            alt:       query,
            title:     query,
            source:    this.name,
            category,
            pageUrl:   `https://www.bing.com/images/search?q=${encodeURIComponent(query)}`,
            scrapedAt: new Date().toISOString(),
          });
        }
        if (images.length === 0) break; // no results at all
      }

      console.log(`[Bing] first=${first} → ${found.length} new | total: ${images.length}`);
      if (images.length >= limit) break;

      first += PER_PAGE;
      if (first > 500) break; // Bing stops returning new results after ~500
      await sleep(600);
    }

    console.log(`[Bing] DONE — ${images.length} images`);
    return images;
  }
}
