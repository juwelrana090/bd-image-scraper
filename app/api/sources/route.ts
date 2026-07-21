import { NextResponse } from "next/server";
import { scraperRegistry } from "@/lib/scrapers";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const SOURCE_ENV_KEYS: Record<string, string> = {
  pexels: "PEXELS_API_KEY",
  unsplash: "UNSPLASH_ACCESS_KEY",
  pixabay: "PIXABAY_API_KEY",
};

const NEWS_SCRAPERS = new Set([
  "prothomalo",
  "dailystar",
  "bdnews24",
  "banglatribune",
  "jugantor",
]);

export async function GET() {
  const sources = Object.entries(scraperRegistry).map(([key, Ctor]) => {
    const s = new Ctor();
    const envKey = SOURCE_ENV_KEYS[key] ?? null;
    const requiresKey = !!envKey;
    const keyConfigured = requiresKey ? !!process.env[envKey!] : false;
    const isNewsScraper = NEWS_SCRAPERS.has(key);

    return {
      key,
      name: s.name,
      categories: Object.keys(s.categories),
      requiresKey,
      keyConfigured: requiresKey ? keyConfigured : false,
      disabled: false,
      envKey,
      isNewsScraper,
    };
  });
  return NextResponse.json(sources);
}
