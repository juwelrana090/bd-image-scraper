import axios from "axios";
import { sleep } from "@/lib/utils";
import type { ScrapeOptions, ImageRecord } from "@/lib/types";
import { BaseScraper } from "@/lib/scrapers/BaseScraper";

interface PixabayHit {
  id: number;
  pageURL: string;
  tags: string;
  largeImageURL: string;
  webformatURL: string;
  imageWidth: number;
  imageHeight: number;
}

interface PixabayResponse {
  totalHits: number;
  hits: PixabayHit[];
}

export class PixabayScraper extends BaseScraper {
  private readonly _categories: Record<string, string> = {
    people: "bangladeshi people",
    women: "bangladesh women",
    men: "bangladesh men",
    rural: "bangladesh village",
    dhaka: "dhaka bangladesh",
    festival: "bangladesh eid festival",
    traditional: "bangladesh traditional",
    workers: "bangladesh workers",
    children: "bangladesh children",
    portrait: "bangladesh portrait",
    face: "bangladeshi portrait face",
    headshot: "bangladesh man woman face closeup",
    nid: "bangladeshi person id photo",
    nid_style: "bangladeshi person id photo",
  };

  constructor() {
    super({ name: "Pixabay", baseUrl: "https://pixabay.com" });
  }

  get categories(): Record<string, string> {
    return this._categories;
  }

  async getImageUrls({ category, limit }: ScrapeOptions): Promise<ImageRecord[]> {
    const apiKey = process.env['PIXABAY_API_KEY'];
    if (!apiKey) throw new Error('Pixabay requires PIXABAY_API_KEY in .env');

    const query   = this._categories[category] ?? this._categories['people']!;
    const images: ImageRecord[] = [];
    const seen    = new Set<string>();
    let   page    = 1;

    while (images.length < limit) {
      const perPage = Math.min(200, Math.max(3, limit - images.length));
      let res;
      try {
        res = await axios.get<PixabayResponse>('https://pixabay.com/api/', {
          params: { key: apiKey, q: query, image_type: 'photo',
                    per_page: perPage, page, safesearch: 'true' },
          timeout: 20_000,
        });
      } catch { break; }

      const hits = res.data.hits ?? [];
      console.log(`[Pixabay] page ${page} → ${hits.length} hits (total: ${res.data.totalHits})`);
      if (hits.length === 0) break;

      for (const hit of hits) {
        if (images.length >= limit) break;
        const url = hit.largeImageURL || hit.webformatURL;
        if (!url || seen.has(url)) continue;
        seen.add(url);
        images.push({
          url, alt: hit.tags, title: hit.tags,
          source: this.name, category,
          pageUrl: hit.pageURL,
          scrapedAt: new Date().toISOString(),
        });
      }

      const fetched = page * perPage;
      if (images.length >= limit || fetched >= res.data.totalHits || hits.length < 3) break;
      page++;
      await sleep(300);
    }

    console.log(`[Pixabay] DONE — collected ${images.length} images`);
    return images;
  }
}
