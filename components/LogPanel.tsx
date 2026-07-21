"use client";
import { useEffect, useRef } from "react";

interface LogEntry {
  level: string;
  message: string;
  timestamp: string;
}

const COLORS: Record<string, string> = {
  info: "#58a6ff",
  success: "#3fb950",
  warn: "#d29922",
  error: "#f85149",
};

export function LogPanel({ log }: { log: LogEntry[] }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [log.length]);

  return (
    <div
      ref={ref}
      className="bg-[#161b22] border border-[#30363d] rounded-lg p-3
                 h-48 overflow-y-auto font-mono text-xs"
    >
      {log.length === 0 && (
        <div className="text-[#8b949e] text-center pt-4">
          Waiting for logs...
        </div>
      )}
      {log.map((entry, i) => (
        <div
          key={i}
          className="py-0.5 border-b border-[#ffffff08] last:border-0"
        >
          <span className="text-[#8b949e] mr-2">
            {new Date(entry.timestamp).toLocaleTimeString()}
          </span>
          <span style={{ color: COLORS[entry.level] ?? "#c9d1d9" }}>
            {entry.message}
          </span>
        </div>
      ))}
    </div>
  );
}
