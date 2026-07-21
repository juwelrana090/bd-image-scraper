import axios from "axios";
import { sleep } from "@/lib/utils";
import type { ScrapeOptions, ImageRecord } from "@/lib/types";
import { BaseScraper } from "@/lib/scrapers/BaseScraper";

interface OpenverseImage {
  id: string;
  title: string;
  url: string;
  foreign_landing_url: string;
  width: number;
  height: number;
}

interface OpenverseResponse {
  count: number;
  next: string | null;
  results: OpenverseImage[];
}

export class OpenverseScraper extends BaseScraper {
  private readonly _categories: Record<string, string> = {
    people: "bangladeshi people",
    women: "bangladesh women",
    rural: "bangladesh village",
    dhaka: "dhaka bangladesh",
    festival: "bangladesh festival",
    traditional: "bangladesh traditional dress",
    workers: "bangladesh workers",
    portrait: "bangladesh portrait",
    face: "bangladeshi portrait",         // shorter = more results
    headshot: "bangladesh person",
    nid: "bangladeshi identity",
    children: "bangladesh children",
  };

  constructor() {
    super({ name: "Openverse", baseUrl: "https://openverse.org" });
  }

  get categories(): Record<string, string> {
    return this._categories;
  }

  async getImageUrls({ category, limit }: ScrapeOptions): Promise<ImageRecord[]> {
    const query   = this._categories[category] ?? this._categories['people']!;
    const images: ImageRecord[] = [];
    const seen    = new Set<string>();
    let   page    = 1;

    while (images.length < limit) {
      const pageSize = Math.min(50, limit - images.length);

      let res;
      try {
        res = await axios.get<OpenverseResponse>('https://api.openverse.org/v1/images/', {
          params: { q: query, page_size: pageSize, page, license_type: 'all', mature: 'false' },
          headers: { 'User-Agent': 'BDImageScraper/1.0' },
          timeout: 20_000,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`[Openverse] page ${page} failed: ${msg}`);
        if (images.length === 0) throw new Error(`Openverse API failed: ${msg}`);
        break;
      }

      const results = res.data.results ?? [];
      console.log(`[Openverse] page ${page} → ${results.length} results | total so far: ${images.length}`);

      if (results.length === 0) break;

      for (const img of results) {
        if (images.length >= limit) break;
        if (!img.url || seen.has(img.url)) continue;
        if (img.width && img.width < 150) continue;
        seen.add(img.url);
        images.push({
          url:       img.url,
          alt:       img.title || query,
          title:     img.title || query,
          source:    this.name,
          category,
          pageUrl:   img.foreign_landing_url || img.url,
          scrapedAt: new Date().toISOString(),
        });
      }

      if (!res.data.next || images.length >= limit) break;
      page++;
      await sleep(500);
    }

    console.log(`[Openverse] DONE — collected ${images.length} images`);
    return images;
  }
}
