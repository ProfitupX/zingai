import { PlayerRef } from '@remotion/player';
import {
  ArrowLeft,
  ArrowRight,
  Crop,
  Layers,
  Redo2,
  Scissors,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import React from 'react';
import { ReelProject, TimelineSegment } from '../types/timeline';
import {
  deleteProjectSegment,
  reorderProjectSegment,
  splitProjectSegment,
  trimProjectSegment,
} from '../utils/timelineUtils';

interface ManualTimelineEditorProps {
  project: ReelProject;
  selectedSegment: TimelineSegment | null;
  playerRef: React.RefObject<PlayerRef | null>;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSelectSegment: (seg: TimelineSegment) => void;
  onChangeProject: (updated: ReelProject) => void;
  onToggleMotion?: (seg: TimelineSegment) => void;
  compact?: boolean;
}

export const ManualTimelineEditor: React.FC<ManualTimelineEditorProps> = ({
  project,
  selectedSegment,
  playerRef,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onSelectSegment,
  onChangeProject,
  onToggleMotion,
  compact = false,
}) => {
  const getPlayheadSec = (): number | undefined => {
    if (!playerRef.current) return undefined;
    return playerRef.current.getCurrentFrame() / project.fps;
  };

  const handleSplit = () => {
    if (!selectedSegment) return;
    const updated = splitProjectSegment(project, selectedSegment.id, getPlayheadSec());
    if (updated !== project) onChangeProject(updated);
  };

  const handleCropStartToPlayhead = () => {
    if (!selectedSegment) return;
    const ph = getPlayheadSec();
    if (typeof ph !== 'number') return;
    const delta = ph - selectedSegment.startSec;
    if (delta <= 0.1 || selectedSegment.endSec - ph < 0.35) return;
    onChangeProject(trimProjectSegment(project, selectedSegment.id, delta, 0));
  };

  const handleCropEndToPlayhead = () => {
    if (!selectedSegment) return;
    const ph = getPlayheadSec();
    if (typeof ph !== 'number') return;
    const delta = ph - selectedSegment.endSec;
    if (delta >= -0.1 || ph - selectedSegment.startSec < 0.35) return;
    onChangeProject(trimProjectSegment(project, selectedSegment.id, 0, delta));
  };

  const handleTrimEdge = (headDelta: number, tailDelta: number) => {
    if (!selectedSegment) return;
    onChangeProject(trimProjectSegment(project, selectedSegment.id, headDelta, tailDelta));
  };

  const handleDelete = () => {
    if (!selectedSegment || project.segments.length <= 1) return;
    const idx = project.segments.findIndex((s) => s.id === selectedSegment.id);
    const updated = deleteProjectSegment(project, selectedSegment.id);
    onChangeProject(updated);
    const nextSel = updated.segments[Math.min(idx, updated.segments.length - 1)];
    if (nextSel) onSelectSegment(nextSel);
  };

  const handleMove = (dir: -1 | 1) => {
    if (!selectedSegment) return;
    onChangeProject(reorderProjectSegment(project, selectedSegment.id, dir));
  };

  const selectedIdx = selectedSegment
    ? project.segments.findIndex((s) => s.id === selectedSegment.id)
    : -1;

  return (
    <div className="w-full rounded-2xl border border-[#E5DDD3] bg-white p-3 space-y-2.5">
      {/* Toolbar: Undo / Redo + Split + Crop + Trim + Delete */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#121114]">
            <Layers className="h-3.5 w-3.5 text-[#6B2CF5]" />
            Timeline ({project.durationSec.toFixed(1)}s • {project.segments.length} cuts)
          </span>

          <div className="flex items-center gap-1 ml-1">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              className="inline-flex items-center gap-1 rounded-full border border-[#D5C9BC] bg-[#FAF6F0] px-2.5 py-0.5 text-[10px] font-bold text-[#121114] hover:border-[#6B2CF5] disabled:opacity-35 transition"
            >
              <Undo2 className="h-3 w-3" />
              Undo
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="Redo (Ctrl+Y)"
              className="inline-flex items-center gap-1 rounded-full border border-[#D5C9BC] bg-[#FAF6F0] px-2.5 py-0.5 text-[10px] font-bold text-[#121114] hover:border-[#6B2CF5] disabled:opacity-35 transition"
            >
              <Redo2 className="h-3 w-3" />
              Redo
            </button>
          </div>
        </div>

        {selectedSegment && (
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={handleSplit}
              title="Split selected clip at current playhead (or midpoint)"
              className="inline-flex items-center gap-1 rounded-full bg-[#FAF6F0] border border-[#D5C9BC] px-2.5 py-0.5 text-[10px] font-bold text-[#121114] hover:border-[#6B2CF5]"
            >
              <Scissors className="h-3 w-3 text-[#6B2CF5]" />
              Split
            </button>

            <button
              type="button"
              onClick={handleCropStartToPlayhead}
              title="Crop left side of selected clip up to current playhead"
              className="inline-flex items-center gap-1 rounded-full bg-[#FAF6F0] border border-[#D5C9BC] px-2 py-0.5 text-[10px] font-bold text-[#121114] hover:border-[#6B2CF5]"
            >
              <Crop className="h-3 w-3 text-[#6B2CF5]" />
              In→Playhead
            </button>

            <button
              type="button"
              onClick={handleCropEndToPlayhead}
              title="Crop right side of selected clip after current playhead"
              className="inline-flex items-center gap-1 rounded-full bg-[#FAF6F0] border border-[#D5C9BC] px-2 py-0.5 text-[10px] font-bold text-[#121114] hover:border-[#6B2CF5]"
            >
              <Crop className="h-3 w-3 text-[#FA4CA5]" />
              Playhead←Out
            </button>

            {!compact && (
              <>
                <button
                  type="button"
                  onClick={() => handleTrimEdge(0.25, 0)}
                  title="Trim +0.25s off start"
                  className="rounded-full bg-[#FAF6F0] border border-[#D5C9BC] px-2 py-0.5 text-[10px] font-bold text-[#121114] hover:border-[#6B2CF5]"
                >
                  +0.25s In
                </button>
                <button
                  type="button"
                  onClick={() => handleTrimEdge(0, -0.25)}
                  title="Trim 0.25s off end"
                  className="rounded-full bg-[#FAF6F0] border border-[#D5C9BC] px-2 py-0.5 text-[10px] font-bold text-[#121114] hover:border-[#6B2CF5]"
                >
                  -0.25s Out
                </button>
              </>
            )}

            <button
              type="button"
              disabled={selectedIdx <= 0}
              onClick={() => handleMove(-1)}
              title="Move clip earlier"
              className="rounded-full bg-[#FAF6F0] border border-[#D5C9BC] p-1 text-[#121114] hover:border-[#6B2CF5] disabled:opacity-35"
            >
              <ArrowLeft className="h-3 w-3" />
            </button>
            <button
              type="button"
              disabled={selectedIdx === -1 || selectedIdx >= project.segments.length - 1}
              onClick={() => handleMove(1)}
              title="Move clip later"
              className="rounded-full bg-[#FAF6F0] border border-[#D5C9BC] p-1 text-[#121114] hover:border-[#6B2CF5] disabled:opacity-35"
            >
              <ArrowRight className="h-3 w-3" />
            </button>

            {onToggleMotion && (
              <button
                type="button"
                onClick={() => onToggleMotion(selectedSegment)}
                className="inline-flex items-center gap-1 rounded-full bg-[#6B2CF5]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#6B2CF5] hover:bg-[#6B2CF5] hover:text-white transition"
              >
                <Sparkles className="h-3 w-3" />
                {selectedSegment.type === 'motion_highlight' ? 'To Video' : 'Add Motion'}
              </button>
            )}

            <button
              type="button"
              disabled={project.segments.length <= 1}
              onClick={handleDelete}
              title="Delete selected clip cut cleanly"
              className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 text-[10px] font-bold text-red-700 hover:bg-red-600 hover:text-white disabled:opacity-35 transition"
            >
              <Trash2 className="h-3 w-3" />
              Cut
            </button>
          </div>
        )}
      </div>

      {/* Scrollable Segment Blocks */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {project.segments.map((seg, idx) => {
          const isSelected = selectedSegment?.id === seg.id;
          const dur = Math.max(0.4, seg.endSec - seg.startSec);
          const widthPx = Math.max(108, Math.round(dur * (compact ? 42 : 54)));
          const isMotion = seg.type === 'motion_highlight';
          const label = isMotion
            ? seg.runtimeMotion?.label || 'Motion'
            : seg.words.slice(0, 3).map((w) => w.text).join(' ') || `Cut #${idx + 1}`;

          return (
            <button
              key={seg.id}
              type="button"
              onClick={() => onSelectSegment(seg)}
              style={{ minWidth: `${widthPx}px` }}
              className={`flex flex-col items-start justify-between rounded-xl border px-2.5 py-2 text-left transition cursor-pointer ${
                isMotion
                  ? isSelected
                    ? 'border-[#6B2CF5] bg-[#6B2CF5] text-white'
                    : 'border-[#6B2CF5]/40 bg-[#E6D8FF]/55 text-[#121114] hover:border-[#6B2CF5]'
                  : isSelected
                    ? 'border-[#121114] bg-[#121114] text-white'
                    : 'border-[#E5DDD3] bg-[#FAF6F0] text-[#121114] hover:border-[#121114]'
              }`}
            >
              <div className="flex items-center justify-between w-full gap-1">
                <span className="text-[9px] font-extrabold uppercase tracking-wider opacity-75">
                  #{idx + 1} • {isMotion ? 'Motion' : 'Video'}
                </span>
                <span className="text-[9px] opacity-70">{dur.toFixed(1)}s</span>
              </div>
              <span className="mt-1 truncate w-full text-[11px] font-bold">{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
