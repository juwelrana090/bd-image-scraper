import axios from "axios";
import { sleep } from "./utils";
import type { ScrapeOptions, ImageRecord } from "./types";
import { BaseScraper } from "./BaseScraper";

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
    nid_style: "bangladeshi person id photo",
  };

  constructor() {
    super({ name: "Pixabay", baseUrl: "https://pixabay.com" });
  }

  get categories(): Record<string, string> {
    return this._categories;
  }

  async getImageUrls({
    category,
    limit,
  }: ScrapeOptions): Promise<ImageRecord[]> {
    const apiKey = process.env["PIXABAY_API_KEY"];
    if (!apiKey)
      throw new Error(
        "Pixabay requires PIXABAY_API_KEY in .env\n" +
          "→ Free (no credit card): https://pixabay.com/api/docs/",
      );

    const query = this._categories[category] ?? this._categories["people"]!;
    const images: ImageRecord[] = [];
    const seen = new Set<string>();
    let page = 1;

    while (images.length < limit) {
      const res = await axios.get<PixabayResponse>("https://pixabay.com/api/", {
        params: {
          key: apiKey,
          q: query,
          image_type: "photo",
          per_page: Math.min(200, limit - images.length),
          page,
          safesearch: "true",
        },
      });

      const hits = res.data.hits ?? [];
      if (hits.length === 0) break;

      for (const hit of hits) {
        if (images.length >= limit) break;
        const url = hit.largeImageURL || hit.webformatURL;
        if (!url || seen.has(url)) continue;

        seen.add(url);
        images.push({
          url,
          alt: hit.tags,
          title: hit.tags,
          source: this.name,
          category,
          pageUrl: hit.pageURL,
          scrapedAt: new Date().toISOString(),
        });
      }

      if (hits.length < 200) break;
      page++;
      if (images.length < limit) await sleep(300);
    }

    return images;
  }
}
