import type { DownloadStats, ImageRecord } from "@/lib/types";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface LogEntry {
  level: "info" | "success" | "error" | "warn";
  message: string;
  timestamp: string;
}

export type ScrapePhase = "idle" | "scraping" | "downloading" | "done";

export interface JobState {
  running: boolean;
  cancelled: boolean;
  jobId: string | null;
  phase: ScrapePhase;
  stats: DownloadStats;
  currentSource: string | null;
  sourceDone: Record<string, { count: number; error?: string }>;
  log: LogEntry[];
  images: (ImageRecord & { localPath: string })[];
  startedAt: string | null;
  completedAt: string | null;
  duration: number | null;
  expectedTotal: number;
}

type SseController = ReadableStreamDefaultController<Uint8Array>;

// ─── Singleton (persists across Next.js hot reloads) ──────────────────────────

const g = globalThis as typeof globalThis & {
  __jobState?: JobState;
  __sseClients?: Set<SseController>;
};

function createInitialState(): JobState {
  return {
    running: false,
    cancelled: false,
    jobId: null,
    phase: "idle",
    stats: { downloaded: 0, failed: 0, skipped: 0, total: 0 },
    currentSource: null,
    sourceDone: {},
    log: [],
    images: [],
    startedAt: null,
    completedAt: null,
    duration: null,
    expectedTotal: 0,
  };
}

if (!g.__jobState) g.__jobState = createInitialState();
if (!g.__sseClients) g.__sseClients = new Set();

export const jobState = g.__jobState!;
export const sseClients = g.__sseClients!;

// ─── State helpers ────────────────────────────────────────────────────────────

export function resetJob(sources: string[], limit: number): void {
  Object.assign(jobState, {
    ...createInitialState(),
    running: true,
    jobId: Date.now().toString(),
    startedAt: new Date().toISOString(),
    phase: "scraping",
    expectedTotal: sources.length * limit,
  });
}

export function addLog(level: LogEntry["level"], message: string): void {
  const entry: LogEntry = {
    level,
    message,
    timestamp: new Date().toISOString(),
  };
  jobState.log.push(entry);
  if (jobState.log.length > 300) jobState.log.shift();
  broadcast({ type: "log", ...entry });
}

// ─── SSE broadcast ────────────────────────────────────────────────────────────

const enc = new TextEncoder();

export function broadcast(event: Record<string, unknown>): void {
  const type = (event["type"] as string) || "message";
  const payload = enc.encode(
    `event: ${type}\ndata: ${JSON.stringify(event)}\n\n`,
  );
  sseClients.forEach((c) => {
    try {
      c.enqueue(payload);
    } catch {
      sseClients.delete(c);
    }
  });
}

export function addSseClient(c: SseController): void {
  sseClients.add(c);
}
export function removeSseClient(c: SseController): void {
  sseClients.delete(c);
}
