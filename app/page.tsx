'use client';
import { useState, useCallback } from 'react';
import { useScraper }   from '@/hooks/useScraper';
import { StatCards }    from '@/components/StatCards';
import { ProgressBar }  from '@/components/ProgressBar';
import { SourcePills }  from '@/components/SourcePills';
import { LogPanel }     from '@/components/LogPanel';
import { ImageCard }    from '@/components/ImageCard';
import { Lightbox }     from '@/components/Lightbox';

export default function Home() {
  const { state, update, startScrape, stopScrape, loadGallery } = useScraper();
  const { sources, selectedSources, category, limit, outputDir,
          faceMode, running, phase, stats, currentSource,
          sourceDone, progress, log, liveImages,
          activeTab, galleryImages } = state;

  const [preview, setPreview] = useState<
    { list: any[]; index: number } | null
  >(null);

  const allCategories = [...new Set([
    'face', 'headshot', 'portrait', 'people', 'women', 'men',
    'rural', 'dhaka', 'festival', 'traditional', 'workers', 'children',
    ...sources.flatMap(s => s.categories),
  ])].sort();

  const openPreview = useCallback((list: any[], index: number) => {
    setPreview({ list, index });
  }, []);

  return (
    <div className="flex flex-col h-screen bg-[#0d1117] text-[#c9d1d9]">

      {/* ── Navbar ──────────────────────────────────────────────────────── */}
      <nav className="flex items-center gap-3 px-6 py-3
                      bg-[#006A4E] border-b border-[#30363d] shrink-0">
        <span className="text-xl">🇧🇩</span>
        <h1 className="font-bold text-lg text-white">BD Image Scraper</h1>
        <span className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5
                         ${running ? 'bg-white/20 text-white' : 'bg-black/20 text-white/60'}`}>
          <span className={`w-2 h-2 rounded-full ${running ? 'bg-[#00ff88] animate-pulse' : 'bg-white/40'}`} />
          {running ? 'LIVE' : 'IDLE'}
        </span>
        {running && currentSource && (
          <span className="text-white/80 text-sm ml-2">⟳ {currentSource}</span>
        )}
        {stats.downloaded > 0 && (
          <span className="ml-auto text-white/80 text-sm">
            ↓ {stats.downloaded} downloaded
          </span>
        )}
      </nav>

      {/* ── Body ────────────────────────────────────────────────────────── */}
      <div className="flex flex-1 overflow-hidden">

        {/* ── Sidebar ───────────────────────────────────────────────────── */}
        <aside className="w-72 shrink-0 bg-[#161b22] border-r border-[#30363d]
                          overflow-y-auto flex flex-col gap-4 p-4">

          {/* Sources */}
          <div>
            <h3 className="text-xs font-bold text-[#8b949e] uppercase mb-2">Sources</h3>
            <div className="space-y-1">
              {sources.map(s => {
                const isDisabledInFaceMode = faceMode && s.isNewsScraper;
                const isChecked = selectedSources.includes(s.key);

                return (
                  <label key={s.key}
                    className={`flex items-center gap-2 px-2 py-1.5 rounded-md
                                border-l-2 transition-all
                                ${isChecked && !isDisabledInFaceMode
                                  ? 'border-[#006A4E] bg-[#21262d]'
                                  : 'border-transparent hover:bg-[#21262d]'}
                                ${s.disabled || isDisabledInFaceMode
                                  ? 'opacity-40 cursor-not-allowed'
                                  : 'cursor-pointer'}`}
                    title={
                      isDisabledInFaceMode
                        ? "Disabled in Face Mode — HTML scrapers cannot find face images"
                        : ""
                    }>
                    <input type="checkbox"
                      disabled={s.disabled || isDisabledInFaceMode}
                      checked={isChecked && !isDisabledInFaceMode}
                      onChange={e => {
                        if (isDisabledInFaceMode) return;
                        if (e.target.checked) {
                          update({ selectedSources: [...selectedSources, s.key] });
                        } else {
                          update({ selectedSources: selectedSources.filter(k => k !== s.key) });
                        }
                      }}
                      className="accent-[#006A4E]" />
                    <span className="flex-1 text-sm">{s.name}</span>
                    {s.disabled
                      ? <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#3d1a1a] text-[#f85149]">dead</span>
                      : isDisabledInFaceMode
                      ? <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#1a1a2d] text-[#58a6ff]">html</span>
                      : !s.requiresKey
                      ? <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#21262d] text-[#8b949e]">free</span>
                      : s.keyConfigured
                      ? <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#0d2818] text-[#3fb950]">key ✓</span>
                      : <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#2d1010] text-[#f85149]">no key</span>}
                  </label>
                );
              })}
            </div>
          </div>

          {/* Test button */}
          <div>
            <button
              onClick={async () => {
                const res = await fetch("/api/test");
                const data = await res.json();
                const msg = Object.entries(data)
                  .map(
                    ([k, v]: [string, any]) =>
                      `${k}: ${
                        v.status === "ok"
                          ? `✓ ${v.count} images (${v.ms}ms)`
                          : `✗ ${v.error}`
                      }`,
                  )
                  .join("\n");
                alert("Source Test Results:\n\n" + msg);
              }}
              className="w-full py-2 rounded-md text-xs border border-[#30363d]
                         text-[#8b949e] hover:border-[#006A4E] hover:text-[#c9d1d9]
                         transition-colors"
            >
              🔍 Test Sources
            </button>
          </div>

          {/* Face Mode */}
          <div>
            <label className="flex items-center gap-3 p-3 rounded-lg cursor-pointer
                              bg-[#21262d] border border-[#30363d]
                              hover:border-[#006A4E] transition-colors">
              <input type="checkbox"
                checked={faceMode}
                onChange={e => {
                  const checked = e.target.checked;
                  if (checked) {
                    // Face mode: select all non-HTML scrapers that are available
                    const faceSources = sources
                      .filter(s =>
                        !s.isNewsScraper &&
                        !s.disabled &&
                        (!s.requiresKey || s.keyConfigured)
                      )
                      .map(s => s.key);
                    update({ faceMode: true, selectedSources: faceSources });
                  } else {
                    // Normal mode: restore all free/configured sources
                    const allSources = sources
                      .filter(s => !s.disabled && (!s.requiresKey || s.keyConfigured))
                      .map(s => s.key);
                    update({ faceMode: false, selectedSources: allSources });
                  }
                }}
                className="accent-[#006A4E] w-4 h-4" />
              <div>
                <div className="text-sm font-semibold">👤 Face-Only Mode</div>
                <div className="text-xs text-[#8b949e]">Portrait & face images</div>
              </div>
            </label>
          </div>

          {/* Category */}
          <div>
            <label className="text-xs font-bold text-[#8b949e] uppercase mb-1 block">Category</label>
            <select
              value={category}
              onChange={e => update({ category: e.target.value })}
              disabled={faceMode}
              className="w-full bg-[#21262d] border border-[#30363d] rounded-md
                         px-3 py-2 text-sm text-[#c9d1d9] focus:border-[#006A4E]
                         focus:outline-none disabled:opacity-50">
              {allCategories.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {/* Limit */}
          <div>
            <label className="text-xs font-bold text-[#8b949e] uppercase mb-1 block">
              Limit per source
            </label>
            <input type="number" min={1} max={5000}
              value={limit}
              onChange={e => update({ limit: parseInt(e.target.value) || 100 })}
              className="w-full bg-[#21262d] border border-[#30363d] rounded-md
                         px-3 py-2 text-sm text-[#c9d1d9] focus:border-[#006A4E]
                         focus:outline-none" />
          </div>

          {/* Output dir */}
          <div>
            <label className="text-xs font-bold text-[#8b949e] uppercase mb-1 block">
              Output directory
            </label>
            <input type="text"
              value={outputDir}
              onChange={e => update({ outputDir: e.target.value })}
              className="w-full bg-[#21262d] border border-[#30363d] rounded-md
                         px-3 py-2 text-sm text-[#c9d1d9] focus:border-[#006A4E]
                         focus:outline-none" />
          </div>

          {/* Buttons */}
          <div className="space-y-2 mt-auto">
            <button
              onClick={startScrape}
              disabled={running}
              className="w-full py-2.5 rounded-lg font-semibold text-sm text-white
                         bg-[#006A4E] hover:bg-[#00a878] disabled:opacity-50
                         disabled:cursor-not-allowed transition-colors">
              {running
                ? phase === 'scraping' ? '⟳ Scraping...' : '⬇ Downloading...'
                : '▶ Start Scraping'}
            </button>
            {running && (
              <button onClick={stopScrape}
                className="w-full py-2.5 rounded-lg font-semibold text-sm
                           border border-[#f85149] text-[#f85149]
                           hover:bg-[#f85149] hover:text-white transition-colors">
                ■ Stop & Reset
              </button>
            )}
          </div>
        </aside>

        {/* ── Main ──────────────────────────────────────────────────────── */}
        <main className="flex-1 overflow-y-auto p-5">

          {/* Tabs */}
          <div className="flex gap-1 mb-5 border-b border-[#30363d] pb-2">
            {(['progress', 'gallery'] as const).map(tab => (
              <button key={tab}
                onClick={() => {
                  update({ activeTab: tab });
                  if (tab === 'gallery') loadGallery();
                }}
                className={`px-4 py-2 rounded-md text-sm transition-colors
                            ${activeTab === tab
                              ? 'bg-[#21262d] text-[#c9d1d9]'
                              : 'text-[#8b949e] hover:text-[#c9d1d9]'}`}>
                {tab === 'progress' ? '⬇ Scrape Progress' : '🖼 Gallery'}
              </button>
            ))}
          </div>

          {/* ── Progress Tab ──────────────────────────────────────────── */}
          {activeTab === 'progress' && (
            <div>
              <StatCards stats={stats} />
              <ProgressBar
                progress={progress} phase={phase}
                currentSource={currentSource} running={running} />
              <SourcePills
                selectedSources={selectedSources}
                currentSource={currentSource}
                sourceDone={sourceDone}
                running={running} phase={phase} />

              {/* Live images */}
              {liveImages.length > 0 && (
                <div className="mb-4">
                  <h3 className="text-sm font-semibold text-[#8b949e] mb-2">
                    Live Images ({liveImages.length})
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4
                                  lg:grid-cols-5 xl:grid-cols-6 gap-3">
                    {liveImages.slice(0, 60).map((img, i) => (
                      <ImageCard key={img.url + i} img={img}
                        onClick={() => openPreview(liveImages, i)} />
                    ))}
                  </div>
                </div>
              )}

              {/* Log */}
              <div>
                <h3 className="text-sm font-semibold text-[#8b949e] mb-2">
                  Activity Log
                </h3>
                <LogPanel log={log} />
              </div>
            </div>
          )}

          {/* ── Gallery Tab ───────────────────────────────────────────── */}
          {activeTab === 'gallery' && (
            <div>
              <div className="flex gap-3 mb-4">
                <button onClick={() => loadGallery()}
                  className="px-4 py-2 text-sm rounded-md border border-[#30363d]
                             text-[#8b949e] hover:text-[#c9d1d9] hover:border-[#006A4E]">
                  ↺ Refresh
                </button>
                <span className="text-sm text-[#8b949e] self-center">
                  {galleryImages.length} images
                </span>
              </div>
              {galleryImages.length === 0
                ? <div className="text-center text-[#8b949e] py-20">
                    No images yet. Run a scrape first.
                  </div>
                : <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4
                                  lg:grid-cols-5 xl:grid-cols-6 gap-3">
                    {galleryImages.map((img, i) => (
                      <ImageCard key={img.webPath} img={img}
                        onClick={() => openPreview(galleryImages, i)} />
                    ))}
                  </div>}
            </div>
          )}
        </main>
      </div>

      {/* ── Lightbox ────────────────────────────────────────────────────── */}
      {preview && (
        <Lightbox
          img={preview.list[preview.index]}
          index={preview.index}
          total={preview.list.length}
          onClose={() => setPreview(null)}
          onNext={() => setPreview(p => p && p.index < p.list.length - 1
            ? { ...p, index: p.index + 1 } : p!)}
          onPrev={() => setPreview(p => p && p.index > 0
            ? { ...p, index: p.index - 1 } : p!)}
        />
      )}
    </div>
  );
}
