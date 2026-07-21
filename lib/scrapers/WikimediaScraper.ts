import axios from 'axios';
import { sleep } from '@/lib/utils';
import type { ScrapeOptions, ImageRecord } from '@/lib/types';
import { BaseScraper } from '@/lib/scrapers/BaseScraper';

// ─── Wikimedia Commons API types ───────────────────────────────────────────────

interface WikiImageInfo {
  url: string;
  thumburl?: string;
  width: number;
  height: number;
  size: number;
}

interface WikiPage {
  title: string;
  imageinfo?: WikiImageInfo[];
}

interface WikiResponse {
  query?: { pages: Record<string, WikiPage> };
  continue?: { gsroffset?: number };
}

const WIKI_API_URL = 'https://commons.wikimedia.org/w/api.php';

/**
 * Wikimedia Commons scraper (FREE — no API key required).
 * Searches for images from Bangladeshi culture, people, and events.
 */
export class WikimediaScraper extends BaseScraper {
  private readonly _categories: Record<string, string> = {
    people:      'bangladeshi people',
    women:       'bangladeshi women',
    rural:       'rural Bangladesh',
    dhaka:       'Dhaka Bangladesh people',
    festival:    'Bangladesh festival',
    traditional: 'Bangladesh traditional',
    workers:     'Bangladesh workers',
    portrait:    'Bangladesh portrait',
    face:        'Bangladesh portrait',          // simpler query = more results
    headshot:    'bangladesh person portrait',
    nid:         'bangladeshi portrait photo',
    children:    'bangladesh children',
  };

  constructor() {
    super({ name: 'Wikimedia Commons', baseUrl: 'https://commons.wikimedia.org' });
  }

  get categories(): Record<string, string> {
    return this._categories;
  }

  async getImageUrls({ category, limit }: ScrapeOptions): Promise<ImageRecord[]> {
    const query     = this._categories[category] ?? this._categories['people']!;
    const images: ImageRecord[] = [];
    const seen      = new Set<string>();
    let   gsroffset = 0;
    let   page      = 1;

    while (images.length < limit) {
      let res;
      try {
        res = await axios.get<WikiResponse>('https://commons.wikimedia.org/w/api.php', {
          params: {
            action: 'query', generator: 'search',
            gsrsearch: query, gsrnamespace: 6,
            gsrlimit: Math.min(20, limit - images.length + 5),
            gsroffset,
            prop: 'imageinfo', iiprop: 'url|dimensions|size',
            iiurlwidth: 800, format: 'json', origin: '*',
          },
          timeout: 20_000,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[Wikimedia] page ${page} failed: ${msg}`);
        // Re-throw so the caller's try/catch can handle and log it properly
        if (images.length === 0) throw new Error(`Wikimedia API failed: ${msg}`);
        break; // If we already have some images, keep them
      }

      const pages = res.data.query?.pages ?? {};
      const vals  = Object.values(pages);
      console.log(`[Wikimedia] page ${page} (offset ${gsroffset}) → ${vals.length} results`);

      if (vals.length === 0) break;

      for (const wp of vals) {
        if (images.length >= limit) break;
        const info = wp.imageinfo?.[0];
        if (!info?.url)            continue;
        if (info.width  < 100)     continue; // only skip very tiny images
        if (info.size   < 2_000)   continue; // only skip < 2KB (trackers)
        if (!/\.(jpe?g|png)$/i.test(info.url)) continue;
        if (seen.has(info.url))    continue;
        seen.add(info.url);
        images.push({
          url:       info.url,
          alt:       wp.title.replace('File:', ''),
          title:     wp.title.replace('File:', ''),
          source:    this.name,
          category,
          pageUrl:   `https://commons.wikimedia.org/wiki/${encodeURIComponent(wp.title)}`,
          scrapedAt: new Date().toISOString(),
        });
      }

      const next = res.data.continue?.gsroffset;
      if (next === undefined || images.length >= limit) break;
      gsroffset = next;
      page++;
      await sleep(600);
    }

    console.log(`[Wikimedia] DONE — collected ${images.length} images`);
    return images;
  }
}