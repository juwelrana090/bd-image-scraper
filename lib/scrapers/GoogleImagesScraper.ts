import axios from "axios";
import { sleep } from "@/lib/utils";
import type { ScrapeOptions, ImageRecord } from "@/lib/types";
import { BaseScraper } from "@/lib/scrapers/BaseScraper";

export class GoogleImagesScraper extends BaseScraper {
  private readonly _categories: Record<string, string> = {
    people: "bangladeshi people",
    women: "bangladeshi women portrait",
    men: "bangladeshi men portrait",
    face: "bangladeshi person face portrait",
    headshot: "bangladesh headshot portrait person",
    nid: "bangladeshi person photo identity",
    portrait: "bangladesh portrait person",
    rural: "bangladesh village people",
    dhaka: "dhaka bangladesh people",
    festival: "bangladesh eid festival celebration",
    traditional: "bangladesh traditional dress",
    workers: "bangladesh workers",
    children: "bangladesh children",
  };

  constructor() {
    super({ name: "Google Images", baseUrl: "https://www.google.com" });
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

    // Google Images uses udm=2 for image search
    let res;
    try {
      res = await axios.get("https://www.google.com/search", {
        params: { q: query, udm: "2", num: 100, hl: "en" },
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Linux; Android 10; K) " +
            "AppleWebKit/537.36 (KHTML, like Gecko) " +
            "Chrome/122.0.6261.105 Mobile Safari/537.36",
          Accept: "text/html",
          "Accept-Language": "en-US,en;q=0.9",
        },
        timeout: 20_000,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`Google Images request failed: ${msg}`);
    }

    const html = res.data as string;

    // Extract original image URLs — Google stores them as "ou":"URL" in script data
    const ouMatches = html.matchAll(/"ou"\s*:\s*"(https?:\/\/[^"]+)"/g);
    for (const match of ouMatches) {
      if (images.length >= limit) break;
      const url = match[1]!;
      if (!url || seen.has(url) || !this.isValidImageUrl(url)) continue;
      // Skip Google's own thumbnails and tracking URLs
      if (url.includes("google.com") || url.includes("gstatic.com")) continue;
      seen.add(url);
      images.push({
        url,
        alt: query,
        title: query,
        source: this.name,
        category,
        pageUrl: `https://www.google.com/search?q=${encodeURIComponent(query)}&udm=2`,
        scrapedAt: new Date().toISOString(),
      });
    }

    // Fallback: extract from data-src or imgurl params
    if (images.length < 5) {
      const imgurlMatches = html.matchAll(/imgurl=(https?%3A%2F%2F[^&"]+)/g);
      for (const match of imgurlMatches) {
        if (images.length >= limit) break;
        try {
          const url = decodeURIComponent(match[1]!);
          if (!url || seen.has(url) || !this.isValidImageUrl(url)) continue;
          if (url.includes("google.com")) continue;
          seen.add(url);
          images.push({
            url,
            alt: query,
            title: query,
            source: this.name,
            category,
            pageUrl: `https://www.google.com/search?q=${encodeURIComponent(query)}&udm=2`,
            scrapedAt: new Date().toISOString(),
          });
        } catch {
          continue;
        }
      }
    }

    console.log(`[Google] DONE — ${images.length} images`);
    return images;
  }
}
