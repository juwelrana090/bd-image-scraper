"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import type { DownloadStats, ImageRecord } from "@/lib/types";
import type { JobState, LogEntry } from "@/lib/store";

export interface SourceInfo {
  key: string;
  name: string;
  categories: string[];
  requiresKey: boolean;
  keyConfigured: boolean;
  disabled: boolean;
  envKey: string | null;
  isNewsScraper: boolean;
}

export interface ScraperState {
  // Config
  sources: SourceInfo[];
  selectedSources: string[];
  category: string;
  limit: number;
  outputDir: string;
  faceMode: boolean;
  // Job
  running: boolean;
  phase: string;
  stats: DownloadStats;
  currentSource: string;
  sourceDone: Record<string, { count: number; error?: string }>;
  progress: number;
  log: LogEntry[];
  liveImages: (ImageRecord & { localPath: string })[];
  // Gallery
  activeTab: "progress" | "gallery";
  galleryImages: {
    webPath: string;
    filename: string;
    source: string;
    category: string;
    size: number;
    mtime: string;
  }[];
  // Preview
  preview: null | {
    img: ImageRecord & { localPath?: string; webPath?: string };
    index: number;
    list: any[];
  };
}

export function useScraper() {
  const [state, setState] = useState<ScraperState>({
    sources: [],
    selectedSources: [],
    category: "people",
    limit: 100,
    outputDir: "./output",
    faceMode: false,
    running: false,
    phase: "idle",
    stats: { downloaded: 0, failed: 0, skipped: 0, total: 0 },
    currentSource: "",
    sourceDone: {},
    progress: 0,
    log: [],
    liveImages: [],
    activeTab: "progress",
    galleryImages: [],
    preview: null,
  });

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sseRef = useRef<EventSource | null>(null);
  const runRef = useRef(false); // stable ref for polling

  // ── Helpers ────────────────────────────────────────────────────────────────

  const update = useCallback((patch: Partial<ScraperState>) => {
    setState((prev) => ({ ...prev, ...patch }));
  }, []);

  // ── Load sources ───────────────────────────────────────────────────────────

  useEffect(() => {
    fetch("/api/sources")
      .then((r) => r.json())
      .then((sources: SourceInfo[]) => {
        const auto = sources
          .filter((s) => !s.disabled && (!s.requiresKey || s.keyConfigured))
          .map((s) => s.key);
        update({ sources, selectedSources: auto });
      });
  }, [update]);

  // ── SSE connection ─────────────────────────────────────────────────────────

  useEffect(() => {
    let sse: EventSource;

    function connect() {
      sse = new EventSource("/api/events");
      sseRef.current = sse;

      sse.addEventListener("connected", (e: Event) => {
        const ev = JSON.parse((e as MessageEvent).data);
        const s: JobState = ev.state;
        setState((prev) => ({
          ...prev,
          running: s.running,
          phase: s.phase,
          stats: s.stats,
          currentSource: s.currentSource ?? "",
          sourceDone: s.sourceDone ?? {},
          log: s.log.slice(-50),
          liveImages: s.images.slice(-200),
          progress: s.running ? 5 : s.phase === "done" ? 100 : 0,
        }));
        runRef.current = s.running;
      });

      sse.addEventListener("start", (e: Event) => {
        const ev = JSON.parse((e as MessageEvent).data);
        runRef.current = true;
        setState((prev) => ({
          ...prev,
          running: true,
          phase: "scraping",
          progress: 3,
          liveImages: [],
          log: [],
          sourceDone: {},
          stats: { downloaded: 0, failed: 0, skipped: 0, total: 0 },
        }));
      });

      sse.addEventListener("source:start", (e: Event) => {
        const ev = JSON.parse((e as MessageEvent).data);
        update({ currentSource: ev.source });
      });

      sse.addEventListener("source:done", (e: Event) => {
        const ev = JSON.parse((e as MessageEvent).data);
        setState((prev) => ({
          ...prev,
          sourceDone: {
            ...prev.sourceDone,
            [ev.source]: { count: ev.count },
          },
        }));
      });

      sse.addEventListener("source:error", (e: Event) => {
        const ev = JSON.parse((e as MessageEvent).data);
        setState((prev) => ({
          ...prev,
          sourceDone: {
            ...prev.sourceDone,
            [ev.source]: { count: 0, error: ev.error },
          },
        }));
      });

      sse.addEventListener("source:skip", (e: Event) => {
        const ev = JSON.parse((e as MessageEvent).data);
        setState((prev) => ({
          ...prev,
          sourceDone: {
            ...prev.sourceDone,
            [ev.source]: { count: 0, error: "skipped (face mode)" },
          },
        }));
      });

      sse.addEventListener("phase:change", (e: Event) => {
        const ev = JSON.parse((e as MessageEvent).data);
        setState((prev) => ({ ...prev, phase: ev.phase, progress: 50 }));
      });

      sse.addEventListener("stats", (e: Event) => {
        const ev = JSON.parse((e as MessageEvent).data);
        setState((prev) => {
          const done = ev.stats.downloaded + ev.stats.failed + ev.stats.skipped;
          const total = Math.max(1, ev.stats.total || done || 1);
          const pct = Math.min(99, Math.round(50 + (done / total) * 49));
          return { ...prev, stats: ev.stats, progress: pct };
        });
      });

      sse.addEventListener("image", (e: Event) => {
        const ev = JSON.parse((e as MessageEvent).data);
        setState((prev) => ({
          ...prev,
          liveImages: [ev.image, ...prev.liveImages].slice(0, 300),
        }));
      });

      sse.addEventListener("log", (e: Event) => {
        const ev = JSON.parse((e as MessageEvent).data);
        setState((prev) => {
          const log = [...prev.log, ev].slice(-50);
          return { ...prev, log };
        });
      });

      sse.addEventListener("complete", (e: Event) => {
        const ev = JSON.parse((e as MessageEvent).data);
        runRef.current = false;
        setState((prev) => ({
          ...prev,
          running: false,
          phase: "done",
          progress: 100,
          stats: ev.stats,
          currentSource: "",
        }));
      });

      sse.addEventListener("cancelled", () => {
        runRef.current = false;
        update({ running: false, phase: "idle", currentSource: "" });
      });

      sse.onerror = () => {
        setTimeout(connect, 3_000);
      };
    }

    connect();
    return () => {
      sse?.close();
    };
  }, [update]);

  // ── Polling fallback (every 1.5s when running) ─────────────────────────────

  useEffect(() => {
    pollRef.current = setInterval(async () => {
      if (!runRef.current) return;
      try {
        const res = await fetch("/api/status");
        if (!res.ok) return;
        const status = await res.json();

        setState((prev) => {
          let pct = prev.progress;
          if (status.phase === "scraping") {
            const done = Object.keys(status.sourceDone ?? {}).length;
            const tot = prev.selectedSources.length || 1;
            pct = Math.max(
              prev.progress,
              Math.min(48, 3 + Math.round((done / tot) * 45)),
            );
          } else if (status.phase === "downloading") {
            const done =
              status.stats.downloaded +
              status.stats.failed +
              status.stats.skipped;
            const total = Math.max(1, status.expectedTotal || done || 1);
            pct = Math.min(99, Math.round(50 + (done / total) * 49));
          } else if (status.phase === "done") {
            pct = 100;
          }

          // Merge new log entries
          const existingTs = new Set(prev.log.map((l) => l.timestamp));
          const newLogs = (status.log as LogEntry[]).filter(
            (l) => !existingTs.has(l.timestamp),
          );

          return {
            ...prev,
            stats: status.stats,
            currentSource: status.currentSource ?? "",
            phase: status.phase,
            running: status.running,
            sourceDone: status.sourceDone ?? prev.sourceDone,
            progress: pct,
            log: [...prev.log, ...newLogs].slice(-50),
          };
        });

        runRef.current = status.running;
        if (!status.running) {
          setState((prev) => ({ ...prev, running: false }));
        }
      } catch {}
    }, 1_500);

    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  // ── Actions ────────────────────────────────────────────────────────────────

  const startScrape = useCallback(async () => {
    const s = state;
    if (!s.selectedSources.length) {
      alert("Select at least one source");
      return;
    }
    if (s.running) {
      alert("Already running");
      return;
    }

    runRef.current = true;
    setState((prev) => ({
      ...prev,
      running: true,
      phase: "scraping",
      progress: 2,
      liveImages: [],
      log: [],
      sourceDone: {},
      stats: { downloaded: 0, failed: 0, skipped: 0, total: 0 },
    }));

    const res = await fetch("/api/scrape", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sources: s.selectedSources,
        category: s.faceMode ? "face" : s.category,
        limit: s.limit,
        outputDir: s.outputDir,
        faceMode: s.faceMode,
      }),
    });

    if (!res.ok) {
      runRef.current = false;
      const err = await res.json();
      update({ running: false, phase: "idle", progress: 0 });
      alert(err.error || "Failed to start");
    }
  }, [state, update]);

  const stopScrape = useCallback(async () => {
    runRef.current = false;
    update({ running: false, phase: "idle", currentSource: "" });
    await fetch("/api/scrape", { method: "DELETE" });
  }, [update]);

  const loadGallery = useCallback(
    async (srcFilter = "", catFilter = "") => {
      const p = new URLSearchParams();
      if (srcFilter) p.set("source", srcFilter);
      if (catFilter) p.set("category", catFilter);
      const res = await fetch("/api/gallery?" + p);
      const data = await res.json();
      update({ galleryImages: data.images });
    },
    [update],
  );

  return { state, setState, update, startScrape, stopScrape, loadGallery };
}
