import { NextRequest, NextResponse } from "next/server";
import path from "path";
import fs from "fs-extra";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(
  _req: NextRequest,
  { params }: { params: { path: string[] } },
) {
  const filePath = path.resolve("./output", ...params.path);
  // Security: ensure path stays within output dir
  const outputDir = path.resolve("./output");
  if (!filePath.startsWith(outputDir)) {
    return new NextResponse("Forbidden", { status: 403 });
  }
  if (!(await fs.pathExists(filePath))) {
    return new NextResponse("Not Found", { status: 404 });
  }
  const buffer = await fs.readFile(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const mimeMap: Record<string, string> = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".gif": "image/gif",
  };
  return new NextResponse(buffer, {
    headers: { "Content-Type": mimeMap[ext] || "image/jpeg" },
  });
}
