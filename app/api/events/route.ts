import { NextRequest, NextResponse } from "next/server";
import {
  addSseClient,
  removeSseClient,
  jobState,
  broadcast,
} from "@/lib/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const enc = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      // Send full current state immediately on connect
      controller.enqueue(
        enc.encode(
          `event: connected\ndata: ${JSON.stringify({ type: "connected", state: jobState })}\n\n`,
        ),
      );
      addSseClient(controller);

      // Heartbeat every 15s to keep connection alive
      const hb = setInterval(() => {
        try {
          controller.enqueue(enc.encode(": ping\n\n"));
        } catch {
          clearInterval(hb);
        }
      }, 15_000);

      req.signal.addEventListener("abort", () => {
        clearInterval(hb);
        removeSseClient(controller);
        try {
          controller.close();
        } catch {}
      });
    },
  });

  return new NextResponse(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
