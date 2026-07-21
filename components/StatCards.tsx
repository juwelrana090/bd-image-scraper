interface Props {
  stats: { downloaded: number; failed: number; skipped: number; total: number };
}
export function StatCards({ stats }: Props) {
  const cards = [
    { label: "Downloaded", value: stats.downloaded, color: "#3fb950" },
    { label: "Failed", value: stats.failed, color: "#f85149" },
    { label: "Skipped", value: stats.skipped, color: "#8b949e" },
    { label: "Total", value: stats.total, color: "#58a6ff" },
  ];
  return (
    <div className="grid grid-cols-4 gap-3 mb-4">
      {cards.map((c) => (
        <div
          key={c.label}
          className="bg-[#161b22] border border-[#30363d] rounded-lg p-4 text-center"
        >
          <div className="text-3xl font-bold mb-1" style={{ color: c.color }}>
            {c.value}
          </div>
          <div className="text-xs text-[#8b949e]">{c.label}</div>
        </div>
      ))}
    </div>
  );
}
