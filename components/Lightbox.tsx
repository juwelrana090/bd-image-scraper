"use client";
import { useEffect } from "react";

interface LightboxImg {
  url?: string;
  localPath?: string;
  webPath?: string;
  title?: string;
  alt?: string;
  source?: string;
  category?: string;
  size?: number;
  filename?: string;
}

interface Props {
  img: LightboxImg;
  index: number;
  total: number;
  onClose: () => void;
  onNext: () => void;
  onPrev: () => void;
}

export function Lightbox({
  img,
  index,
  total,
  onClose,
  onNext,
  onPrev,
}: Props) {
  const src = img.localPath || img.webPath || img.url;

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") onNext();
      if (e.key === "ArrowLeft") onPrev();
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose, onNext, onPrev]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/92 flex items-center justify-center p-5"
      onClick={onClose}
    >
      {/* Close */}
      <button
        onClick={onClose}
        className="absolute top-4 right-5 w-10 h-10 rounded-full
                   bg-white/10 text-white text-xl flex items-center justify-center
                   hover:bg-white/20 z-10"
      >
        ✕
      </button>

      {/* Counter */}
      <div className="absolute top-5 left-1/2 -translate-x-1/2 text-[#8b949e] text-sm">
        {index + 1} / {total}
      </div>

      {/* Prev */}
      <button
        onClick={(e) => {
          e.stopPropagation();
          onPrev();
        }}
        disabled={index === 0}
        className="absolute left-4 w-12 h-12 rounded-full bg-white/10 text-white
                   text-3xl flex items-center justify-center
                   disabled:opacity-20 hover:bg-white/20"
      >
        ‹
      </button>

      {/* Content */}
      <div
        className="flex flex-col items-center gap-4 max-w-[90vw]"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src={src}
          alt={img.title || ""}
          className="max-w-[85vw] max-h-[72vh] object-contain rounded-lg"
          style={{ boxShadow: "0 8px 40px rgba(0,0,0,0.6)" }}
        />

        {/* Meta bar */}
        <div
          className="flex items-center gap-4 flex-wrap justify-center
                        bg-[#161b22]/95 border border-[#30363d]
                        rounded-xl px-5 py-3 text-sm"
        >
          {img.source && (
            <span
              className="px-3 py-1 rounded-full text-xs font-bold
                             bg-[#0d2818] text-[#3fb950]"
            >
              {img.source}
            </span>
          )}
          {img.category && (
            <span
              className="px-3 py-1 rounded-full text-xs font-bold
                             bg-[#0d1f2d] text-[#58a6ff]"
            >
              {img.category}
            </span>
          )}
          <span className="text-[#8b949e] text-xs truncate max-w-[200px]">
            {img.title || img.alt}
          </span>
          <div className="flex gap-2 ml-2">
            <a
              href={src}
              download={img.filename || "image.jpg"}
              className="px-4 py-1.5 rounded-md bg-[#006A4E] text-white text-xs
                         font-semibold hover:bg-[#00a878]"
            >
              ⬇ Download
            </a>
            {img.url && (
              <button
                onClick={() => window.open(img.url, "_blank")}
                className="px-4 py-1.5 rounded-md border border-[#58a6ff]
                           text-[#58a6ff] text-xs hover:bg-[#58a6ff]/10"
              >
                ↗ Source
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Next */}
      <button
        onClick={(e) => {
          e.stopPropagation();
          onNext();
        }}
        disabled={index >= total - 1}
        className="absolute right-4 w-12 h-12 rounded-full bg-white/10 text-white
                   text-3xl flex items-center justify-center
                   disabled:opacity-20 hover:bg-white/20"
      >
        ›
      </button>
    </div>
  );
}
