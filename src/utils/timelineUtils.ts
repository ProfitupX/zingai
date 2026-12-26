import { v4 as uuidv4 } from 'uuid';
import { ReelProject, TimelineSegment } from '../types/timeline';

export function repackSegmentsContiguously(segments: TimelineSegment[]): {
  segments: TimelineSegment[];
  durationSec: number;
} {
  let cursor = 0;
  const packed: TimelineSegment[] = [];

  for (const seg of segments) {
    const srcDur = Math.max(0.25, +(seg.sourceEndSec - seg.sourceStartSec).toFixed(3));
    const shift = cursor - seg.startSec;
    const newStart = +cursor.toFixed(3);
    const newEnd = +(cursor + srcDur).toFixed(3);

    packed.push({
      ...seg,
      startSec: newStart,
      endSec: newEnd,
      words: seg.words.map((w) => ({
        ...w,
        startSec: +Math.max(newStart, Math.min(newEnd - 0.06, w.startSec + shift)).toFixed(3),
        endSec: +Math.min(
          newEnd,
          Math.max(newStart + 0.06, w.endSec + shift)
        ).toFixed(3),
      })),
    });
    cursor = newEnd;
  }

  return {
    segments: packed,
    durationSec: packed.length > 0 ? packed[packed.length - 1].endSec : 0,
  };
}

export function splitProjectSegment(
  project: ReelProject,
  segId: string,
  playheadSec?: number
): ReelProject {
  const idx = project.segments.findIndex((s) => s.id === segId);
  if (idx === -1) return project;

  const seg = project.segments[idx];
  const dur = seg.endSec - seg.startSec;
  if (dur < 0.7) return project;

  const splitAt =
    typeof playheadSec === 'number' &&
    playheadSec > seg.startSec + 0.3 &&
    playheadSec < seg.endSec - 0.3
      ? +playheadSec.toFixed(3)
      : +(seg.startSec + dur / 2).toFixed(3);

  const srcOffset = splitAt - seg.startSec;
  const srcSplit = +(seg.sourceStartSec + srcOffset).toFixed(3);

  const firstHalf: TimelineSegment = {
    ...seg,
    endSec: splitAt,
    sourceEndSec: srcSplit,
    words: seg.words
      .filter((w) => w.startSec < splitAt)
      .map((w) => ({
        ...w,
        endSec: +Math.min(splitAt, w.endSec).toFixed(3),
      })),
  };

  const secondHalf: TimelineSegment = {
    id: uuidv4(),
    type: 'a_roll',
    startSec: splitAt,
    endSec: seg.endSec,
    sourceStartSec: srcSplit,
    sourceEndSec: seg.sourceEndSec,
    zoomFrom: 1.0,
    zoomTo: project.style.zoomIntensity,
    transitionIn: 'none',
    words: seg.words
      .filter((w) => w.startSec >= splitAt)
      .map((w) => ({
        ...w,
        startSec: +Math.max(splitAt, w.startSec).toFixed(3),
      })),
  };

  const nextSegs = [...project.segments];
  nextSegs.splice(idx, 1, firstHalf, secondHalf);
  const repacked = repackSegmentsContiguously(nextSegs);

  return {
    ...project,
    durationSec: repacked.durationSec,
    segments: repacked.segments,
  };
}

export function trimProjectSegment(
  project: ReelProject,
  segId: string,
  headDeltaSec: number,
  tailDeltaSec: number
): ReelProject {
  const seg = project.segments.find((s) => s.id === segId);
  if (!seg) return project;

  const maxSourceLimit = Math.max(project.sourceDurationSec || seg.sourceEndSec + 10, seg.sourceEndSec);
  const newSrcStart = +Math.max(
    0,
    Math.min(seg.sourceEndSec - 0.35, seg.sourceStartSec + headDeltaSec)
  ).toFixed(3);
  const newSrcEnd = +Math.min(
    maxSourceLimit,
    Math.max(newSrcStart + 0.35, seg.sourceEndSec + tailDeltaSec)
  ).toFixed(3);

  const actualHeadDelta = newSrcStart - seg.sourceStartSec;
  const actualTailDelta = newSrcEnd - seg.sourceEndSec;
  const absTrimStart = seg.startSec + actualHeadDelta;
  const absTrimEnd = seg.endSec + actualTailDelta;

  const trimmedSeg: TimelineSegment = {
    ...seg,
    sourceStartSec: newSrcStart,
    sourceEndSec: newSrcEnd,
    startSec: +seg.startSec.toFixed(3),
    endSec: +(seg.startSec + (newSrcEnd - newSrcStart)).toFixed(3),
    words: seg.words
      .filter((w) => w.endSec > absTrimStart + 0.04 && w.startSec < absTrimEnd - 0.04)
      .map((w) => {
        const shiftedStart = w.startSec - actualHeadDelta;
        const shiftedEnd = w.endSec - actualHeadDelta;
        const maxWordEnd = seg.startSec + (newSrcEnd - newSrcStart);
        return {
          ...w,
          startSec: +Math.max(seg.startSec, Math.min(maxWordEnd - 0.06, shiftedStart)).toFixed(3),
          endSec: +Math.min(maxWordEnd, Math.max(seg.startSec + 0.06, shiftedEnd)).toFixed(3),
        };
      }),
  };

  const nextSegs = project.segments.map((s) => (s.id === segId ? trimmedSeg : s));
  const repacked = repackSegmentsContiguously(nextSegs);

  return {
    ...project,
    durationSec: repacked.durationSec,
    segments: repacked.segments,
  };
}

export function deleteProjectSegment(project: ReelProject, segId: string): ReelProject {
  if (project.segments.length <= 1) return project;
  const remaining = project.segments.filter((s) => s.id !== segId);
  const repacked = repackSegmentsContiguously(remaining);
  return {
    ...project,
    durationSec: repacked.durationSec,
    segments: repacked.segments,
  };
}

export function reorderProjectSegment(
  project: ReelProject,
  segId: string,
  direction: -1 | 1
): ReelProject {
  const idx = project.segments.findIndex((s) => s.id === segId);
  const targetIdx = idx + direction;
  if (idx === -1 || targetIdx < 0 || targetIdx >= project.segments.length) return project;

  const next = [...project.segments];
  const [item] = next.splice(idx, 1);
  next.splice(targetIdx, 0, item);
  const repacked = repackSegmentsContiguously(next);

  return {
    ...project,
    durationSec: repacked.durationSec,
    segments: repacked.segments,
  };
}
