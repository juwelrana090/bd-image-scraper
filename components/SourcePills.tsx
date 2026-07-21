interface SourceStatus {
  done?: boolean;
  error?: string;
  count?: number;
}

interface Props {
  selectedSources: string[];
  currentSource: string;
  sourceDone: Record<string, { count: number; error?: string }>;
  running: boolean;
  phase: string;
}

export function SourcePills({
  selectedSources,
  currentSource,
  sourceDone,
  running,
  phase,
}: Props) {
  if (!running && phase !== "downloading" && phase !== "done") return null;

  return (
    <div className="flex flex-wrap gap-2 mb-4">
      {selectedSources.map((src) => {
        const done = sourceDone[src];
        const isActive = src === currentSource;
        const hasError = !!done?.error;
        const isDone = !!done && !isActive;
        const isSkipped = done?.error?.includes("skipped");

        const bg = isSkipped
          ? "#1a1a2d"
          : hasError
            ? "#2d1010"
            : isDone
              ? "#0d2818"
              : isActive
                ? "#0d1f2d"
                : "#21262d";

        const color = isSkipped
          ? "#58a6ff"
          : hasError
            ? "#f85149"
            : isDone
              ? "#3fb950"
              : isActive
                ? "#58a6ff"
                : "#8b949e";

        const icon = isSkipped
          ? "⊘ "
          : hasError
            ? "✗ "
            : isDone
              ? "✓ "
              : isActive
                ? "⟳ "
                : "";

        return (
          <span
            key={src}
            className="px-3 py-1 rounded-full text-xs font-medium border border-[#30363d] transition-all duration-300"
            style={{ background: bg, color }}
          >
            {icon}
            {src}
            {done?.count != null && !hasError && (
              <span className="opacity-60 ml-1">{done.count}</span>
            )}
          </span>
        );
      })}
    </div>
  );
}
