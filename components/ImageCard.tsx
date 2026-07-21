interface Props {
  img: {
    url?: string;
    localPath?: string;
    webPath?: string;
    title?: string;
    alt?: string;
    source: string;
    category: string;
  };
  onClick: () => void;
}
export function ImageCard({ img, onClick }: Props) {
  const src = img.localPath || img.webPath || img.url || "";
  return (
    <div
      onClick={onClick}
      className="bg-[#161b22] border border-[#30363d] rounded-lg
                 overflow-hidden cursor-pointer group
                 transition-transform hover:scale-[1.02]"
    >
      <div className="relative h-36 bg-[#21262d] overflow-hidden">
        <img
          src={src}
          alt={img.alt || img.title || ""}
          className="w-full h-full object-cover"
          onError={(e) => {
            (e.target as HTMLImageElement).style.display = "none";
          }}
        />
        <div
          className="absolute inset-0 bg-[#006A4E]/75 opacity-0
                        group-hover:opacity-100 transition-opacity
                        flex items-center justify-center
                        text-white text-sm font-semibold"
        >
          🔍 Preview
        </div>
      </div>
      <div className="p-2">
        <div className="flex gap-1 mb-1">
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#0d2818] text-[#3fb950]">
            {img.source}
          </span>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#0d1f2d] text-[#58a6ff]">
            {img.category}
          </span>
        </div>
        <p className="text-[11px] text-[#8b949e] truncate">
          {img.title || img.alt}
        </p>
      </div>
    </div>
  );
}
