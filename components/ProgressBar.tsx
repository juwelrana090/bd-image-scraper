interface Props {
  progress: number;
  phase: string;
  currentSource: string;
  running: boolean;
}
export function ProgressBar({
  progress,
  phase,
  currentSource,
  running,
}: Props) {
  const label =
    phase === "scraping"
      ? `⟳ Scraping ${currentSource || "..."}`
      : phase === "downloading"
        ? `⬇ Downloading...`
        : phase === "done"
          ? `✓ Complete`
          : "";

  const color = phase === "done" ? "#3fb950" : "#006A4E";

  if (!running && phase !== "done") return null;

  return (
    <div className="mb-4">
      <div className="flex justify-between items-center mb-2">
        <span className="text-sm font-semibold text-[#c9d1d9]">{label}</span>
        <span className="text-sm text-[#8b949e]">{progress}%</span>
      </div>
      <div className="h-2 bg-[#21262d] rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${progress}%`, background: color }}
        />
      </div>
    </div>
  );
}
