import { NextResponse } from "next/server";
import { jobState } from "@/lib/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    running: jobState.running,
    phase: jobState.phase,
    stats: jobState.stats,
    currentSource: jobState.currentSource,
    sourceDone: jobState.sourceDone,
    log: jobState.log.slice(-10),
    imageCount: jobState.images.length,
    expectedTotal: jobState.expectedTotal,
    duration: jobState.duration,
  });
}
