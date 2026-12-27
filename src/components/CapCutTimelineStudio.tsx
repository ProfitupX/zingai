import { PlayerRef } from '@remotion/player';
import {
  ArrowLeft,
  ArrowRight,
  Copy,
  Crop,
  Film,
  Music,
  Pause,
  Play,
  Plus,
  Redo2,
  Scissors,
  Smile,
  Sparkles,
  Trash2,
  Type,
  Undo2,
  Volume2,
  VolumeX,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { OverlayTrackItem, ReelProject, TimelineSegment } from '../types/timeline';
import {
  addOverlayTrackItem,
  deleteProjectSegment,
  duplicateProjectSegment,
  reorderProjectSegment,
  splitProjectSegment,
  trimProjectSegment,
} from '../utils/timelineUtils';

interface CapCutTimelineStudioProps {
  project: ReelProject;
  selectedSegment: TimelineSegment | null;
  selectedOverlayId: string | null;
  playerRef: React.RefObject<PlayerRef | null>;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSelectSegment: (seg: TimelineSegment) => void;
  onSelectOverlay: (item: OverlayTrackItem) => void;
  onChangeProject: (updated: ReelProject) => void;
  onToggleMotion: (seg: TimelineSegment) => void;
  onOpenTransitionInspector: (seg: TimelineSegment) => void;
  onOpenCaptionInspector: (seg: TimelineSegment) => void;
  onReplayLiveAutoEdit: () => void;
}

const STICKER_PRESETS = ['🔥', '💯', '🚀', '⚡', '💰', '🎯', '✨', '👇'];

export const CapCutTimelineStudio: React.FC<CapCutTimelineStudioProps> = ({
  project,
  selectedSegment,
  selectedOverlayId,
  playerRef,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onSelectSegment,
  onSelectOverlay,
  onChangeProject,
  onToggleMotion,
  onOpenTransitionInspector,
  onOpenCaptionInspector,
  onReplayLiveAutoEdit,
}) => {
  const [playheadSec, setPlayheadSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [pxPerSec, setPxPerSec] = useState(64);
  const [showStickerPicker, setShowStickerPicker] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const totalDur = Math.max(1, project.durationSec);
  const trackWidth = Math.max(620, Math.round(totalDur * pxPerSec) + 40);

  // Sync playhead smoothly with @remotion/player
  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const p = playerRef.current;
      if (p) {
        try {
          const sec = p.getCurrentFrame() / project.fps;
          setPlayheadSec((prev) => (Math.abs(prev - sec) > 0.01 ? sec : prev));
          setIsPlaying(p.isPlaying());
        } catch {
          // ignore before player mount
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playerRef, project.fps]);

  const seekToSec = (sec: number) => {
    const clamped = Math.max(0, Math.min(totalDur - 0.02, sec));
    setPlayheadSec(clamped);
    if (playerRef.current) {
      playerRef.current.seekTo(Math.round(clamped * project.fps));
    }
  };

  const togglePlay = () => {
    const p = playerRef.current;
    if (!p) return;
    if (p.isPlaying()) {
      p.pause();
      setIsPlaying(false);
    } else {
      p.play();
      setIsPlaying(true);
    }
  };

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, e.clientX - rect.left);
    seekToSec(x / pxPerSec);
  };

  const handleSplit = () => {
    if (!selectedSegment) return;
    const updated = splitProjectSegment(project, selectedSegment.id, playheadSec);
    if (updated !== project) onChangeProject(updated);
  };

  const handleCropStartToPlayhead = () => {
    if (!selectedSegment) return;
    const delta = playheadSec - selectedSegment.startSec;
    if (delta <= 0.1 || selectedSegment.endSec - playheadSec < 0.35) return;
    onChangeProject(trimProjectSegment(project, selectedSegment.id, delta, 0));
  };

  const handleCropEndToPlayhead = () => {
    if (!selectedSegment) return;
    const delta = playheadSec - selectedSegment.endSec;
    if (delta >= -0.1 || playheadSec - selectedSegment.startSec < 0.35) return;
    onChangeProject(trimProjectSegment(project, selectedSegment.id, 0, delta));
  };

  const handleDuplicate = () => {
    if (!selectedSegment) return;
    onChangeProject(duplicateProjectSegment(project, selectedSegment.id));
  };

  const handleDelete = () => {
    if (!selectedSegment || project.segments.length <= 1) return;
    const idx = project.segments.findIndex((s) => s.id === selectedSegment.id);
    const updated = deleteProjectSegment(project, selectedSegment.id);
    onChangeProject(updated);
    const nextSel = updated.segments[Math.min(idx, updated.segments.length - 1)];
    if (nextSel) onSelectSegment(nextSel);
  };

  const handleAddOverlay = (kind: 'text' | 'sticker', textVal: string) => {
    const startSec = +Math.max(0, Math.min(totalDur - 0.6, playheadSec)).toFixed(2);
    const endSec = +Math.min(totalDur, startSec + 2.2).toFixed(2);
    const { project: nextProj, itemId } = addOverlayTrackItem(project, {
      kind,
      text: textVal,
      startSec,
      endSec,
      xPct: 50,
      yPct: kind === 'sticker' ? 26 : 32,
      fontSizePx: kind === 'sticker' ? 54 : 44,
      color: '#FFFFFF',
      bgColor: kind === 'text' ? project.style.primaryAccent || '#D90429' : undefined,
      scale: 1,
    });
    onChangeProject(nextProj);
    const created = nextProj.overlayItems?.find((o) => o.id === itemId);
    if (created) onSelectOverlay(created);
    setShowStickerPicker(false);
  };

  // Group words into caption track blocks for Track T1
  const captionBlocks = useMemo(() => {
    const blocks: Array<{
      id: string;
      text: string;
      startSec: number;
      endSec: number;
      seg: TimelineSegment;
    }> = [];
    for (const seg of project.segments) {
      for (let i = 0; i < seg.words.length; i += 2) {
        const chunk = seg.words.slice(i, i + 2);
        if (chunk.length === 0) continue;
        blocks.push({
          id: chunk[0].id,
          text: chunk.map((w) => w.text).join(' '),
          startSec: chunk[0].startSec,
          endSec: chunk[chunk.length - 1].endSec,
          seg,
        });
      }
    }
    return blocks;
  }, [project.segments]);

  const rulerTicks = useMemo(() => {
    const step = pxPerSec < 50 ? 2 : 1;
    const ticks: number[] = [];
    for (let s = 0; s <= Math.ceil(totalDur); s += step) {
      ticks.push(s);
    }
    return ticks;
  }, [totalDur, pxPerSec]);

  const selectedIdx = selectedSegment
    ? project.segments.findIndex((s) => s.id === selectedSegment.id)
    : -1;
  const playheadLeftPx = Math.round(playheadSec * pxPerSec);

  return (
    <div className="w-full rounded-[22px] border-2 border-[#17143A] bg-[#141229] text-white shadow-[4px_4px_0px_#17143A] overflow-hidden select-none">
      {/* CapCut NLE Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#1B1836] px-3 py-2">
        {/* Left: Transport + Timecode + Undo/Redo */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={togglePlay}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-[#BFFF0A] text-[#17143A] hover:bg-[#d7ff52] cursor-pointer"
            title="Play / Pause"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
          </button>

          <span className="font-mono text-[11px] font-bold text-white/90 px-1.5">
            {playheadSec.toFixed(1)}s <span className="text-white/40">/ {totalDur.toFixed(1)}s</span>
          </span>

          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            className="rounded-lg bg-white/10 p-1.5 text-white/85 hover:bg-white/20 disabled:opacity-30 cursor-pointer"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            className="rounded-lg bg-white/10 p-1.5 text-white/85 hover:bg-white/20 disabled:opacity-30 cursor-pointer"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Center: CapCut Editing Tools */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={handleSplit}
            disabled={!selectedSegment}
            title="Split clip at playhead"
            className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[10px] font-bold hover:bg-[#5546FF] disabled:opacity-35 cursor-pointer"
          >
            <Scissors className="h-3 w-3 text-[#BFFF0A]" /> Split
          </button>
          <button
            type="button"
            onClick={handleCropStartToPlayhead}
            disabled={!selectedSegment}
            className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[10px] font-bold hover:bg-[#5546FF] disabled:opacity-35 cursor-pointer"
          >
            <Crop className="h-3 w-3 text-[#7FE3FF]" /> In→Cut
          </button>
          <button
            type="button"
            onClick={handleCropEndToPlayhead}
            disabled={!selectedSegment}
            className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[10px] font-bold hover:bg-[#5546FF] disabled:opacity-35 cursor-pointer"
          >
            <Crop className="h-3 w-3 text-[#FF7BCA]" /> Cut←Out
          </button>
          <button
            type="button"
            onClick={handleDuplicate}
            disabled={!selectedSegment}
            title="Duplicate clip"
            className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[10px] font-bold hover:bg-[#5546FF] disabled:opacity-35 cursor-pointer"
          >
            <Copy className="h-3 w-3" /> Dup
          </button>
          <button
            type="button"
            disabled={!selectedSegment || selectedIdx <= 0}
            onClick={() => selectedSegment && onChangeProject(reorderProjectSegment(project, selectedSegment.id, -1))}
            className="rounded-lg bg-white/10 p-1 hover:bg-[#5546FF] disabled:opacity-30 cursor-pointer"
            title="Move left"
          >
            <ArrowLeft className="h-3 w-3" />
          </button>
          <button
            type="button"
            disabled={!selectedSegment || selectedIdx >= project.segments.length - 1}
            onClick={() => selectedSegment && onChangeProject(reorderProjectSegment(project, selectedSegment.id, 1))}
            className="rounded-lg bg-white/10 p-1 hover:bg-[#5546FF] disabled:opacity-30 cursor-pointer"
            title="Move right"
          >
            <ArrowRight className="h-3 w-3" />
          </button>

          {selectedSegment && (
            <button
              type="button"
              onClick={() => onToggleMotion(selectedSegment)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#5546FF] px-2 py-1 text-[10px] font-extrabold text-white hover:bg-[#6B5BFF] cursor-pointer"
            >
              <Sparkles className="h-3 w-3 text-[#BFFF0A]" />
              {selectedSegment.type === 'motion_highlight' ? 'To Video' : 'Add Motion'}
            </button>
          )}

          <button
            type="button"
            onClick={() => handleAddOverlay('text', 'KEY INSIGHT')}
            className="inline-flex items-center gap-1 rounded-lg bg-[#FF7BCA]/20 border border-[#FF7BCA]/40 px-2 py-1 text-[10px] font-bold text-[#FF7BCA] hover:bg-[#FF7BCA] hover:text-[#17143A] cursor-pointer"
          >
            <Plus className="h-3 w-3" />
            <Type className="h-3 w-3" /> Text
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowStickerPicker((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#FFD426]/20 border border-[#FFD426]/40 px-2 py-1 text-[10px] font-bold text-[#FFD426] hover:bg-[#FFD426] hover:text-[#17143A] cursor-pointer"
            >
              <Smile className="h-3 w-3" /> Sticker
            </button>
            {showStickerPicker && (
              <div className="absolute right-0 bottom-8 z-50 flex gap-1 rounded-xl border border-white/20 bg-[#17143A] p-1.5 shadow-xl">
                {STICKER_PRESETS.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => handleAddOverlay('sticker', st)}
                    className="rounded-lg p-1 text-base hover:bg-white/15 cursor-pointer"
                  >
                    {st}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onReplayLiveAutoEdit}
            title="Watch AI auto-edit this timeline live!"
            className="inline-flex items-center gap-1 rounded-lg bg-[#BFFF0A]/15 border border-[#BFFF0A]/50 px-2 py-1 text-[10px] font-black text-[#BFFF0A] hover:bg-[#BFFF0A] hover:text-[#17143A] cursor-pointer"
          >
            <Wand2 className="h-3 w-3" /> Watch AI Edit
          </button>

          <button
            type="button"
            disabled={!selectedSegment || project.segments.length <= 1}
            onClick={handleDelete}
            title="Delete selected clip"
            className="rounded-lg bg-red-500/20 p-1.5 text-red-300 hover:bg-red-500 hover:text-white disabled:opacity-30 cursor-pointer"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>

        {/* Right: Zoom Controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPxPerSec((z) => Math.max(36, z - 16))}
            className="rounded bg-white/10 p-1 hover:bg-white/20 cursor-pointer"
            title="Zoom out timeline"
          >
            <ZoomOut className="h-3 w-3" />
          </button>
          <span className="text-[9px] font-mono text-white/60 w-8 text-center">
            {Math.round((pxPerSec / 64) * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setPxPerSec((z) => Math.min(144, z + 16))}
            className="rounded bg-white/10 p-1 hover:bg-white/20 cursor-pointer"
            title="Zoom in timeline"
          >
            <ZoomIn className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Multi-Track NLE Workspace */}
      <div className="flex">
        {/* Track Headers Column */}
        <div className="w-20 shrink-0 border-r border-white/10 bg-[#181531] text-[9px] font-extrabold uppercase tracking-wider text-white/60">
          <div className="h-6 border-b border-white/10 flex items-center px-2">Time</div>
          <div className="h-7 border-b border-white/5 flex items-center gap-1 px-2 text-[#FF7BCA]">
            <Type className="h-2.5 w-2.5" /> Overlays
          </div>
          <div className="h-12 border-b border-white/5 flex items-center gap-1 px-2 text-[#BFFF0A]">
            <Film className="h-2.5 w-2.5" /> Video/FX
          </div>
          <div className="h-7 border-b border-white/5 flex items-center gap-1 px-2 text-[#FFD426]">
            <Sparkles className="h-2.5 w-2.5" /> Captions
          </div>
          <div className="h-6 border-b border-white/5 flex items-center gap-1 px-2 text-[#7FE3FF]">
            <Volume2 className="h-2.5 w-2.5" /> SFX
          </div>
          <div className="h-6 flex items-center gap-1 px-2 text-emerald-300">
            <Music className="h-2.5 w-2.5" /> BGM
          </div>
        </div>

        {/* Scrollable Multi-Track Lane Area */}
        <div ref={scrollContainerRef} className="flex-1 overflow-x-auto relative">
          <div style={{ width: `${trackWidth}px` }} className="relative">
            {/* Scrubber Time Ruler */}
            <div
              onPointerDown={handleRulerPointerDown}
              className="h-6 border-b border-white/10 bg-[#1D1A3B] relative cursor-pointer"
            >
              {rulerTicks.map((s) => (
                <div
                  key={s}
                  style={{ left: `${Math.round(s * pxPerSec)}px` }}
                  className="absolute top-0 bottom-0 border-l border-white/20 pl-1 text-[9px] font-mono text-white/55 flex items-center"
                >
                  {s}s
                </div>
              ))}
            </div>

            {/* Track V2: Overlays & Stickers */}
            <div className="h-7 border-b border-white/5 relative bg-[#16132E]/70">
              {(project.overlayItems || []).map((ov) => {
                const left = Math.round(ov.startSec * pxPerSec);
                const w = Math.max(44, Math.round((ov.endSec - ov.startSec) * pxPerSec));
                const active = selectedOverlayId === ov.id;
                return (
                  <button
                    key={ov.id}
                    type="button"
                    onClick={() => {
                      seekToSec(ov.startSec);
                      onSelectOverlay(ov);
                    }}
                    style={{ left: `${left}px`, width: `${w}px` }}
                    className={`absolute top-1 bottom-1 rounded-md px-1.5 text-[9px] font-extrabold truncate border transition cursor-pointer ${
                      active
                        ? 'border-white bg-[#FF7BCA] text-[#17143A]'
                        : 'border-[#FF7BCA]/50 bg-[#FF7BCA]/25 text-[#FF7BCA] hover:bg-[#FF7BCA]/40'
                    }`}
                  >
                    {ov.kind === 'sticker' ? ov.text : `T: ${ov.text}`}
                  </button>
                );
              })}
            </div>

            {/* Track V1: Main Video Cuts & Motion Scenes + Transition Diamonds */}
            <div className="h-12 border-b border-white/5 relative bg-[#121024]">
              {project.segments.map((seg, idx) => {
                const left = Math.round(seg.startSec * pxPerSec);
                const w = Math.max(38, Math.round((seg.endSec - seg.startSec) * pxPerSec) - 2);
                const isSel = selectedSegment?.id === seg.id;
                const isMotion = seg.type === 'motion_highlight';
                const label = isMotion
                  ? seg.runtimeMotion?.headline || seg.runtimeMotion?.label || 'Motion'
                  : seg.words.slice(0, 3).map((wObj) => wObj.text).join(' ') || `Clip ${idx + 1}`;
                const speed = seg.playbackRate && Math.abs(seg.playbackRate - 1) > 0.03 ? seg.playbackRate : null;
                const hasTrans = (seg.runtimeTransition?.kind || seg.transitionIn) !== 'none';

                return (
                  <React.Fragment key={seg.id}>
                    <button
                      type="button"
                      onClick={() => {
                        seekToSec(seg.startSec);
                        onSelectSegment(seg);
                      }}
                      style={{ left: `${left}px`, width: `${w}px` }}
                      className={`absolute top-1 bottom-1 rounded-lg border px-2 flex flex-col justify-between text-left overflow-hidden transition cursor-pointer ${
                        isMotion
                          ? isSel
                            ? 'border-[#BFFF0A] bg-[#5546FF] text-white'
                            : 'border-[#7C6FFF]/60 bg-[#3B2FC9]/80 text-white/95 hover:border-white'
                          : isSel
                            ? 'border-[#BFFF0A] bg-[#2B2752] text-white'
                            : 'border-white/20 bg-[#211E42] text-white/85 hover:border-white/50'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full gap-1 text-[8px] font-black uppercase">
                        <span className={isMotion ? 'text-[#BFFF0A]' : 'text-[#7FE3FF]'}>
                          {isMotion ? 'FX' : `#${idx + 1}`}
                        </span>
                        <div className="flex items-center gap-1">
                          {speed && (
                            <span className="rounded bg-[#FFD426] px-1 text-[#17143A]">
                              {speed.toFixed(1)}x
                            </span>
                          )}
                          {seg.muted && <VolumeX className="h-2.5 w-2.5 text-[#FF5A3C]" />}
                        </div>
                      </div>
                      <span className="truncate text-[10px] font-bold leading-tight">{label}</span>
                    </button>

                    {/* CapCut Transition Diamond Between Cuts */}
                    {idx > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          seekToSec(seg.startSec);
                          onOpenTransitionInspector(seg);
                        }}
                        title={`Transition: ${seg.runtimeTransition?.kind || seg.transitionIn}`}
                        style={{ left: `${left - 8}px` }}
                        className={`absolute top-1/2 -translate-y-1/2 z-20 h-4 w-4 rotate-45 rounded-[3px] border flex items-center justify-center cursor-pointer transition ${
                          hasTrans
                            ? 'border-[#17143A] bg-[#BFFF0A] text-[#17143A] shadow-[0_0_8px_#BFFF0A]'
                            : 'border-white/40 bg-[#17143A] text-white/60 hover:bg-[#5546FF] hover:text-white'
                        }`}
                      >
                        <span className="-rotate-45 text-[8px] font-black">
                          {hasTrans ? '⚡' : '+'}
                        </span>
                      </button>
                    )}
                  </React.Fragment>
                );
              })}
            </div>

            {/* Track T1: Timed Caption Phrases */}
            <div className="h-7 border-b border-white/5 relative bg-[#16132E]/50">
              {captionBlocks.map((blk) => {
                const left = Math.round(blk.startSec * pxPerSec);
                const w = Math.max(26, Math.round((blk.endSec - blk.startSec) * pxPerSec) - 2);
                return (
                  <button
                    key={blk.id}
                    type="button"
                    onClick={() => {
                      seekToSec(blk.startSec);
                      onOpenCaptionInspector(blk.seg);
                    }}
                    style={{ left: `${left}px`, width: `${w}px` }}
                    className="absolute top-1 bottom-1 rounded bg-[#FFD426]/20 border border-[#FFD426]/45 px-1.5 text-[9px] font-bold text-[#FFD426] truncate hover:bg-[#FFD426] hover:text-[#17143A] transition cursor-pointer"
                  >
                    {blk.text}
                  </button>
                );
              })}
            </div>

            {/* Track A1: Beat Sound Effects */}
            <div className="h-6 border-b border-white/5 relative bg-[#121024]">
              {project.segments.map((seg) => {
                if (!seg.customSfxUrl || !project.style.sfxEnabled) return null;
                const left = Math.round(seg.startSec * pxPerSec);
                return (
                  <button
                    key={`sfx-${seg.id}`}
                    type="button"
                    onClick={() => {
                      seekToSec(seg.startSec);
                      onOpenTransitionInspector(seg);
                    }}
                    style={{ left: `${left}px`, width: '64px' }}
                    className="absolute top-0.5 bottom-0.5 rounded bg-[#7FE3FF]/25 border border-[#7FE3FF]/60 px-1.5 text-[8px] font-extrabold text-[#7FE3FF] truncate cursor-pointer"
                  >
                    ♪ SFX
                  </button>
                );
              })}
            </div>

            {/* Track A2: BGM Music Track */}
            <div className="h-6 relative bg-[#0F0D1D]">
              {project.style.bgmEnabled && project.customBgmUrl && (
                <div
                  style={{ left: 0, width: `${Math.round(totalDur * pxPerSec)}px` }}
                  className="absolute top-0.5 bottom-0.5 rounded bg-emerald-400/20 border border-emerald-400/50 px-2 flex items-center text-[9px] font-bold text-emerald-300 truncate"
                >
                  ♫ Background Music ({Math.round((project.style.bgmVolume ?? 0.1) * 100)}%)
                </div>
              )}
            </div>

            {/* Vertical Scrubber Playhead Needle */}
            <div
              style={{ left: `${playheadLeftPx}px` }}
              className="pointer-events-none absolute top-0 bottom-0 z-30 w-0.5 bg-[#BFFF0A] shadow-[0_0_10px_#BFFF0A]"
            >
              <div className="h-3 w-3 -ml-[5px] rounded-b-full bg-[#BFFF0A]" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
