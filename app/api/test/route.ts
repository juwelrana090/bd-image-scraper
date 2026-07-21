import { NextResponse } from "next/server";
import { createScraper, scraperRegistry } from "@/lib/scrapers";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const results: Record<
    string,
    {
      status: "ok" | "error" | "skip";
      count?: number;
      error?: string;
      ms?: number;
    }
  > = {};

  // Test free API sources + direct scrapers (skip news scrapers and key-required)
  const testSources = ["wikimedia", "openverse", "bing", "duckduckgo", "google"];

  for (const key of testSources) {
    const start = Date.now();
    try {
      const scraper = createScraper(key);
      const imgs = await scraper.getImageUrls({
        category: "people",
        limit: 3, // just 3 to test quickly
      });
      results[key] = {
        status: "ok",
        count: imgs.length,
        ms: Date.now() - start,
      };
    } catch (err) {
      results[key] = {
        status: "error",
        error: err instanceof Error ? err.message : String(err),
        ms: Date.now() - start,
      };
    }
  }

  return NextResponse.json(results);
}
