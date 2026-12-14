import React, { useMemo, useRef, useState } from 'react';
import { Player, PlayerRef } from '@remotion/player';
import {
  Download,
  Eye,
  Film,
  Layers,
  RefreshCw,
  Sliders,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import { CardInspector } from './components/CardInspector';
import { ExportModal } from './components/ExportModal';
import { UploadPanel } from './components/UploadPanel';
import { WordStyleEditor } from './components/WordStyleEditor';
import { ReelComposition } from './remotion/ReelComposition';
import {
  CaptionMode,
  DEFAULT_STYLE_CONFIG,
  ReelProject,
  SfxType,
  TimelineSegment,
  TransitionType,
} from './types/timeline';

function createDemoProject(): ReelProject {
  return {
    id: 'demo-editorial-reel',
    title: 'Scripting Hook — Tanglish Demo',
    videoUrl: '',
    sourceVideoPath: '',
    fps: 30,
    width: 1080,
    height: 1920,
    durationSec: 12,
    sourceDurationSec: 12,
    captionMode: 'tanglish_spoken',
    style: { ...DEFAULT_STYLE_CONFIG },
    segments: [
      {
        id: 'demo_1',
        type: 'a_roll',
        startSec: 0,
        endSec: 3.2,
        sourceStartSec: 0,
        sourceEndSec: 3.2,
        zoomFrom: 1.0,
        zoomTo: 1.06,
        transitionIn: 'none',
        sfxIn: 'none',
        words: [
          { id: 'w1', text: 'Scripting', startSec: 0.1, endSec: 0.65, style: 'bold_underline' },
          { id: 'w2', text: 'thaan unga', startSec: 0.65, endSec: 1.25, style: 'regular' },
          { id: 'w3', text: 'content-a', startSec: 1.25, endSec: 1.8, style: 'red_box', lineBreakAfter: true },
          { id: 'w4', text: 'hold', startSec: 1.8, endSec: 2.2, style: 'script' },
          { id: 'w5', text: 'pannudha?', startSec: 2.2, endSec: 2.9, style: 'regular' },
        ],
      },
      {
        id: 'demo_2',
        type: 'white_card',
        startSec: 3.2,
        endSec: 5.8,
        sourceStartSec: 3.2,
        sourceEndSec: 5.8,
        transitionIn: 'light_sweep',
        sfxIn: 'whoosh_pop',
        words: [],
        cardData: {
          variant: 'stat_3d_card',
          showGrid: true,
          topText: 'namma ippo',
          heroStat: '10K',
          highlightText: '10K',
          bottomText: 'followers cross pannitom!',
        },
      },
      {
        id: 'demo_3',
        type: 'white_card',
        startSec: 5.8,
        endSec: 8.6,
        sourceStartSec: 5.8,
        sourceEndSec: 8.6,
        transitionIn: 'light_sweep',
        sfxIn: 'pop',
        words: [],
        cardData: {
          variant: 'icon_card',
          showGrid: false,
          icon: 'document_search',
          highlightText: 'scripting',
          bottomText: 'secret-a simple-a solren',
        },
      },
      {
        id: 'demo_4',
        type: 'white_card',
        startSec: 8.6,
        endSec: 12.0,
        sourceStartSec: 8.6,
        sourceEndSec: 12.0,
        transitionIn: 'light_sweep',
        sfxIn: 'whoosh_pop',
        words: [],
        cardData: {
          variant: 'editorial_mix',
          showGrid: false,
          scriptText: 'rewrite',
          topText: 'pannalam in a',
          highlightText: 'simple way',
          bottomText: 'that actually works!',
        },
      },
    ],
  };
}

export function App() {
  const [project, setProject] = useState<ReelProject | null>(null);
  const [selectedSegId, setSelectedSegId] = useState<string | null>(null);
  const [captionMode, setCaptionMode] = useState<CaptionMode>('tanglish_spoken');
  const [removeSilences, setRemoveSilences] = useState(true);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showSafeZone, setShowSafeZone] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);

  const playerRef = useRef<PlayerRef>(null);

  const selectedSegment = useMemo(() => {
    if (!project) return null;
    return project.segments.find((s) => s.id === selectedSegId) || project.segments[0] || null;
  }, [project, selectedSegId]);

  const handleUploadFile = async (file: File) => {
    setIsAnalyzing(true);
    setErrorMsg(null);
    try {
      const formData = new FormData();
      formData.append('video', file);
      formData.append('captionMode', captionMode);
      formData.append('removeSilences', String(removeSilences));

      const res = await fetch('/api/analyze', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Video analysis failed');

      setProject(data.project);
      setSelectedSegId(data.project.segments[0]?.id ?? null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleReanalyze = async () => {
    if (!project || !project.sourceVideoPath) return;
    setIsAnalyzing(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/reanalyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceVideoPath: project.sourceVideoPath,
          videoUrl: project.videoUrl,
          title: project.title,
          captionMode,
          removeSilences,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Re-analysis failed');
      setProject(data.project);
      setSelectedSegId(data.project.segments[0]?.id ?? null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Re-analysis failed');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleLoadDemo = () => {
    const demo = createDemoProject();
    setProject(demo);
    setSelectedSegId(demo.segments[0].id);
    setErrorMsg(null);
  };

  const updateSegment = (updated: TimelineSegment) => {
    if (!project) return;
    setProject({
      ...project,
      segments: project.segments.map((s) => (s.id === updated.id ? updated : s)),
    });
  };

  const toggleSegmentType = (seg: TimelineSegment) => {
    if (seg.type === 'a_roll') {
      const wordsText = seg.words.map((w) => w.text).join(' ');
      const highlight =
        seg.words.find((w) => w.style === 'red_box' || w.style === 'bold_underline')?.text ||
        seg.words[0]?.text ||
        'Key Point';

      updateSegment({
        ...seg,
        type: 'white_card',
        transitionIn: 'light_sweep',
        sfxIn: 'whoosh_pop',
        cardData: seg.cardData || {
          variant: 'red_bar_card',
          showGrid: true,
          topText: wordsText.split(' ').slice(0, 3).join(' '),
          highlightText: highlight,
          bottomText: '',
        },
      });
    } else {
      updateSegment({
        ...seg,
        type: 'a_roll',
        transitionIn: 'none',
        sfxIn: 'none',
      });
    }
  };

  const seekToSegment = (seg: TimelineSegment) => {
    setSelectedSegId(seg.id);
    if (playerRef.current && project) {
      playerRef.current.seekTo(Math.round(seg.startSec * project.fps));
    }
  };

  const durationInFrames = project
    ? Math.max(30, Math.round(project.durationSec * project.fps))
    : 180;

  return (
    <div className="flex h-screen flex-col bg-[#0B0B0D] text-zinc-100 overflow-hidden">
      {/* Studio Top Bar */}
      <header className="flex items-center justify-between border-b border-zinc-800/80 bg-[#111115] px-5 py-3">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#E11D25] to-[#9E0B0F] shadow-lg shadow-[#E11D25]/25">
            <Film className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-bold tracking-tight text-white">
                Tanglish Reel Studio
              </h1>
              <span className="rounded-full bg-[#E11D25]/15 px-2 py-0.5 text-[10px] font-semibold text-[#E11D25] border border-[#E11D25]/30">
                Editorial AI
              </span>
            </div>
            <p className="text-[11px] text-zinc-400">
              9:16 Kinetic Tanglish Captions • White Motion Cards • 3D Crimson Stats
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {project?.sourceVideoPath && (
            <button
              type="button"
              onClick={handleReanalyze}
              disabled={isAnalyzing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
              Regenerate Tanglish
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowSafeZone((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
              showSafeZone
                ? 'border-[#E11D25] bg-[#E11D25]/15 text-[#E11D25]'
                : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            IG Safe Zone
          </button>

          <button
            type="button"
            disabled={!project}
            onClick={() => setShowExportModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#D91414] to-[#E11D25] px-4 py-2 text-xs font-bold text-white shadow-lg shadow-[#E11D25]/25 hover:brightness-110 disabled:opacity-40 transition"
          >
            <Download className="h-3.5 w-3.5" />
            Export 1080p MP4
          </button>
        </div>
      </header>

      {/* Main 3-Column Studio Workspace */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Sidebar: Upload + Style Controls */}
        <aside className="w-76 shrink-0 border-r border-zinc-800/80 bg-[#101014] p-4 overflow-y-auto space-y-5">
          <UploadPanel
            captionMode={captionMode}
            onCaptionModeChange={setCaptionMode}
            removeSilences={removeSilences}
            onRemoveSilencesChange={setRemoveSilences}
            isAnalyzing={isAnalyzing}
            onUploadFile={handleUploadFile}
            onLoadDemo={handleLoadDemo}
            hasProject={Boolean(project)}
          />

          {errorMsg && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
              {errorMsg}
            </div>
          )}

          {project && (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3.5 space-y-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                <Sliders className="h-3.5 w-3.5 text-[#E11D25]" />
                Theme & Audio Mix
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                  <span>Caption Vertical Position</span>
                  <span>{project.style.captionYPercent}%</span>
                </div>
                <input
                  type="range"
                  min={45}
                  max={78}
                  value={project.style.captionYPercent}
                  onChange={(e) =>
                    setProject({
                      ...project,
                      style: { ...project.style, captionYPercent: Number(e.target.value) },
                    })
                  }
                  className="w-full accent-[#E11D25]"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                  <span>White Card Grid Opacity</span>
                  <span>{Math.round(project.style.gridOpacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={70}
                  value={Math.round(project.style.gridOpacity * 100)}
                  onChange={(e) =>
                    setProject({
                      ...project,
                      style: { ...project.style, gridOpacity: Number(e.target.value) / 100 },
                    })
                  }
                  className="w-full accent-[#E11D25]"
                />
              </div>

              <div className="pt-1 border-t border-zinc-800 space-y-2.5">
                <label className="flex items-center justify-between text-xs text-zinc-300 cursor-pointer">
                  <span className="flex items-center gap-1.5">
                    <Volume2 className="h-3.5 w-3.5 text-zinc-400" />
                    Whoosh / Pop SFX
                  </span>
                  <input
                    type="checkbox"
                    checked={project.style.sfxEnabled}
                    onChange={(e) =>
                      setProject({
                        ...project,
                        style: { ...project.style, sfxEnabled: e.target.checked },
                      })
                    }
                    className="h-4 w-4 accent-[#E11D25]"
                  />
                </label>

                <label className="flex items-center justify-between text-xs text-zinc-300 cursor-pointer">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-zinc-400" />
                    Subtle Lo-Fi Beat
                  </span>
                  <input
                    type="checkbox"
                    checked={project.style.bgmEnabled}
                    onChange={(e) =>
                      setProject({
                        ...project,
                        style: { ...project.style, bgmEnabled: e.target.checked },
                      })
                    }
                    className="h-4 w-4 accent-[#E11D25]"
                  />
                </label>
              </div>
            </div>
          )}
        </aside>

        {/* Center Stage: Live 9:16 Remotion Preview + Segment Strip */}
        <main className="flex-1 flex flex-col items-center justify-between bg-[#0B0B0D] p-5 overflow-hidden">
          {!project ? (
            <div className="flex flex-1 flex-col items-center justify-center text-center max-w-md">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#E11D25]/20 to-zinc-900 border border-[#E11D25]/30">
                <Sparkles className="h-8 w-8 text-[#E11D25]" />
              </div>
              <h2 className="text-xl font-bold text-white">
                Upload Video → Auto Tanglish Editorial Reel
              </h2>
              <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
                Unoda raw vertical video-va upload pannu. AI speech-a listen panni natural{' '}
                <span className="text-white font-medium">Tanglish kinetic captions</span>,{' '}
                <span className="text-[#E11D25] font-semibold">crimson red boxes</span>, and{' '}
                <span className="text-white font-medium">white motion-graphic cards</span> auto-va
                generate pannum.
              </p>
              <button
                type="button"
                onClick={handleLoadDemo}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#E11D25] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#D91414] transition"
              >
                <Sparkles className="h-4 w-4" />
                Try Interactive Style Demo
              </button>
            </div>
          ) : (
            <>
              {/* Phone Frame Preview */}
              <div className="flex flex-1 items-center justify-center w-full min-h-0">
                <div
                  className="relative h-full max-h-[640px] aspect-[9/16] rounded-[28px] overflow-hidden border-[3px] border-zinc-800 shadow-[0_24px_80px_rgba(0,0,0,0.75)] bg-black"
                >
                  <Player
                    ref={playerRef}
                    component={ReelComposition as unknown as React.FC<Record<string, unknown>>}
                    inputProps={{
                      project,
                      showSafeZone,
                    }}
                    durationInFrames={durationInFrames}
                    compositionWidth={1080}
                    compositionHeight={1920}
                    fps={project.fps}
                    controls
                    loop
                    style={{
                      width: '100%',
                      height: '100%',
                    }}
                  />
                </div>
              </div>

              {/* Bottom Visual Timeline Strip */}
              <div className="w-full mt-4 rounded-xl border border-zinc-800/90 bg-[#121216] p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    <Layers className="h-3.5 w-3.5 text-[#E11D25]" />
                    Editorial Timeline ({project.durationSec.toFixed(1)}s)
                  </span>
                  <span className="text-[11px] text-zinc-500">
                    Click any beat to jump & edit
                  </span>
                </div>
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {project.segments.map((seg, idx) => {
                    const isSelected = selectedSegment?.id === seg.id;
                    const dur = Math.max(0.5, seg.endSec - seg.startSec);
                    const widthPx = Math.max(105, Math.round(dur * 48));
                    const label =
                      seg.type === 'white_card'
                        ? seg.cardData?.heroStat || seg.cardData?.highlightText || 'White Card'
                        : seg.words.slice(0, 3).map((w) => w.text).join(' ') || `A-Roll #${idx + 1}`;

                    return (
                      <button
                        key={seg.id}
                        type="button"
                        onClick={() => seekToSegment(seg)}
                        style={{ minWidth: `${widthPx}px` }}
                        className={`flex flex-col items-start justify-between rounded-lg border px-2.5 py-2 text-left transition ${
                          seg.type === 'white_card'
                            ? 'bg-[#F4F4F4] text-[#141414] border-zinc-300'
                            : 'bg-zinc-900 text-zinc-100 border-zinc-700'
                        } ${isSelected ? 'ring-2 ring-[#E11D25]' : 'opacity-85 hover:opacity-100'}`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                              seg.type === 'white_card'
                                ? 'bg-[#E11D25] text-white'
                                : 'bg-zinc-700 text-zinc-200'
                            }`}
                          >
                            {seg.type === 'white_card' ? 'CARD' : 'A-ROLL'}
                          </span>
                          <span className="text-[10px] opacity-65 font-mono">
                            {seg.startSec.toFixed(1)}s
                          </span>
                        </div>
                        <span className="mt-1.5 w-full truncate text-xs font-semibold">
                          {label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </main>

        {/* Right Inspector: Segment / Caption / White Card Editor */}
        <aside className="w-88 shrink-0 border-l border-zinc-800/80 bg-[#101014] p-4 overflow-y-auto">
          {!selectedSegment ? (
            <div className="flex h-full items-center justify-center text-center text-xs text-zinc-500">
              Select a segment on the timeline to edit Tanglish captions or White Card graphics.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#E11D25]">
                    {selectedSegment.type === 'white_card'
                      ? 'White Motion Card'
                      : 'A-Roll + Kinetic Captions'}
                  </span>
                  <div className="text-xs text-zinc-400 font-mono mt-0.5">
                    {selectedSegment.startSec.toFixed(2)}s → {selectedSegment.endSec.toFixed(2)}s
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => toggleSegmentType(selectedSegment)}
                  className="rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:border-[#E11D25] hover:bg-[#E11D25]/15 transition"
                >
                  {selectedSegment.type === 'white_card'
                    ? 'Switch to A-Roll'
                    : 'Convert to White Card'}
                </button>
              </div>

              {/* Transition & SFX Controls */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-zinc-400 mb-1">
                    Entry Transition
                  </label>
                  <select
                    value={selectedSegment.transitionIn}
                    onChange={(e) =>
                      updateSegment({
                        ...selectedSegment,
                        transitionIn: e.target.value as TransitionType,
                      })
                    }
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="none">Snappy Cut</option>
                    <option value="light_sweep">Light Sweep Flash</option>
                    <option value="whip_zoom">Whip Blur</option>
                    <option value="flash_cut">White Flash</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase text-zinc-400 mb-1">
                    Transition SFX
                  </label>
                  <select
                    value={selectedSegment.sfxIn}
                    onChange={(e) =>
                      updateSegment({
                        ...selectedSegment,
                        sfxIn: e.target.value as SfxType,
                      })
                    }
                    className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="none">None</option>
                    <option value="whoosh_pop">Whoosh + Pop</option>
                    <option value="whoosh">Air Whoosh</option>
                    <option value="pop">Crisp Pop</option>
                    <option value="shutter">Camera Shutter</option>
                  </select>
                </div>
              </div>

              {/* Mode-specific Editor */}
              {selectedSegment.type === 'white_card' ? (
                <CardInspector segment={selectedSegment} onChange={updateSegment} />
              ) : (
                <>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3">
                    <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                      <span>Punch-in Zoom End</span>
                      <span>{(selectedSegment.zoomTo ?? 1.05).toFixed(2)}×</span>
                    </div>
                    <input
                      type="range"
                      min={100}
                      max={115}
                      value={Math.round((selectedSegment.zoomTo ?? 1.05) * 100)}
                      onChange={(e) =>
                        updateSegment({
                          ...selectedSegment,
                          zoomTo: Number(e.target.value) / 100,
                        })
                      }
                      className="w-full accent-[#E11D25]"
                    />
                  </div>
                  <WordStyleEditor segment={selectedSegment} onChange={updateSegment} />
                </>
              )}
            </div>
          )}
        </aside>
      </div>

      {showExportModal && project && (
        <ExportModal project={project} onClose={() => setShowExportModal(false)} />
      )}
    </div>
  );
}

export default App;
