import { NextResponse } from "next/server";
import { scraperRegistry } from "@/lib/scrapers";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const SOURCE_ENV_KEYS: Record<string, string> = {
  google: "SERPAPI_KEY",
  pexels: "PEXELS_API_KEY",
  unsplash: "UNSPLASH_ACCESS_KEY",
  pixabay: "PIXABAY_API_KEY",
};

export async function GET() {
  const sources = Object.entries(scraperRegistry).map(([key, Ctor]) => {
    const s = new Ctor();
    const envKey = SOURCE_ENV_KEYS[key] ?? null;
    const requiresKey = !!envKey;
    const disabled = key === "google";
    const keyConfigured =
      requiresKey && !disabled ? !!process.env[envKey!] : false;

    return {
      key,
      name: s.name,
      categories: Object.keys(s.categories),
      requiresKey,
      keyConfigured: disabled ? false : keyConfigured,
      disabled,
      envKey,
    };
  });
  return NextResponse.json(sources);
}
