import axios from "axios";
import { sleep } from "@/lib/utils";
import type { ScrapeOptions, ImageRecord } from "@/lib/types";
import { BaseScraper } from "@/lib/scrapers/BaseScraper";

interface DDGImageResult {
  image: string;
  thumbnail: string;
  url: string;
  title: string;
  width: number;
  height: number;
}

interface DDGResponse {
  results: DDGImageResult[];
  next?: string;
}

export class DuckDuckGoScraper extends BaseScraper {
  private readonly _categories: Record<string, string> = {
    people: "bangladeshi people",
    women: "bangladeshi women portrait",
    men: "bangladeshi men portrait",
    face: "bangladeshi person portrait face closeup",
    headshot: "bangladesh headshot portrait",
    nid: "bangladeshi person identity portrait",
    portrait: "bangladesh portrait person",
    rural: "bangladesh village people",
    dhaka: "dhaka bangladesh people street",
    festival: "bangladesh festival eid people",
    traditional: "bangladesh traditional saree dress",
    workers: "bangladesh workers garment",
    children: "bangladesh children school",
  };

  constructor() {
    super({ name: "DuckDuckGo", baseUrl: "https://duckduckgo.com" });
  }

  get categories(): Record<string, string> {
    return this._categories;
  }

  async getImageUrls({
    category,
    limit,
  }: ScrapeOptions): Promise<ImageRecord[]> {
    const query = this._categories[category] ?? this._categories["people"]!;
    const images: ImageRecord[] = [];
    const seen = new Set<string>();

    // Step 1: Get vqd token (required for image API)
    let vqd: string;
    try {
      const initRes = await axios.get("https://duckduckgo.com/", {
        params: { q: query },
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
          Accept: "text/html",
          "Accept-Language": "en-US,en;q=0.9",
        },
        timeout: 15_000,
      });
      const match = (initRes.data as string).match(/vqd=["']?([\d-]+)["']?/);
      if (!match?.[1])
        throw new Error("Could not extract vqd token from DuckDuckGo");
      vqd = match[1];
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`DuckDuckGo init failed: ${msg}`);
    }

    // Step 2: Paginate image results
    let offset = 0;

    while (images.length < limit) {
      let res;
      try {
        res = await axios.get<DDGResponse>("https://duckduckgo.com/i.js", {
          params: {
            q: query,
            o: "json",
            p: "-1",
            s: offset,
            u: "bing",
            f: ",,,,,",
            l: "us-en",
            vqd,
          },
          headers: {
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
            Accept: "application/json",
            "Accept-Language": "en-US,en;q=0.9",
            Referer: "https://duckduckgo.com/",
          },
          timeout: 15_000,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new Error(`DuckDuckGo images failed: ${msg}`);
      }

      const results = res.data.results ?? [];
      console.log(
        `[DDG] offset=${offset} → ${results.length} results | total: ${images.length}`,
      );

      if (results.length === 0) break;

      for (const item of results) {
        if (images.length >= limit) break;
        const url = item.image;
        if (!url || seen.has(url) || !this.isValidImageUrl(url)) continue;
        if (item.width < 100 || item.height < 100) continue;
        seen.add(url);
        images.push({
          url,
          alt: item.title || query,
          title: item.title || query,
          source: this.name,
          category,
          pageUrl: item.url || "",
          scrapedAt: new Date().toISOString(),
        });
      }

      if (!res.data.next || images.length >= limit) break;
      offset += results.length;
      await sleep(500);
    }

    console.log(`[DDG] DONE — ${images.length} images`);
    return images;
  }
}
