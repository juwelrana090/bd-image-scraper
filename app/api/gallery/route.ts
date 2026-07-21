import { NextRequest, NextResponse } from "next/server";
import path from "path";
import fs from "fs-extra";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const srcFilter = searchParams.get("source") ?? "";
  const catFilter = searchParams.get("category") ?? "";
  const outputDir = path.resolve(process.env.OUTPUT_DIR || "./output");

  const files: {
    webPath: string;
    filename: string;
    source: string;
    category: string;
    size: number;
    mtime: string;
  }[] = [];

  const exts = new Set([".jpg", ".jpeg", ".png", ".webp", ".gif"]);

  async function walk(dir: string) {
    if (!(await fs.pathExists(dir))) return;
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        await walk(full);
        continue;
      }
      if (!exts.has(path.extname(e.name).toLowerCase())) continue;
      const rel = path.relative(outputDir, full).replace(/\\/g, "/");
      const parts = rel.split("/");
      const src = parts[0] ?? "";
      const cat = parts[1] ?? "";
      if (srcFilter && src !== srcFilter) continue;
      if (catFilter && cat !== catFilter) continue;
      const stat = await fs.stat(full);
      files.push({
        webPath: "/output/" + rel,
        filename: e.name,
        source: src,
        category: cat,
        size: stat.size,
        mtime: stat.mtime.toISOString(),
      });
    }
  }

  await walk(outputDir);
  files.sort((a, b) => b.mtime.localeCompare(a.mtime));
  return NextResponse.json({
    images: files.slice(0, 500),
    total: files.length,
  });
}
