import React, { useMemo } from 'react';
import {
  AbsoluteFill,
  Audio,
  OffthreadVideo,
  Sequence,
  getRemotionEnvironment,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { computeSegmentCameraTransform } from '../lib/canvasCaptionRenderer';
import { buildCssFilterForVisualEffect } from '../lib/runtimeEffectsRenderer';
import { ReelProject, TimelineSegment } from '../types/timeline';
import { KineticCaptionLayer } from './components/KineticCaptionLayer';
import { OverlayTrackLayer } from './components/OverlayTrackLayer';
import { RuntimeEffectOverlay } from './components/RuntimeEffectOverlay';
import { RuntimeMotionFrame } from './components/RuntimeMotionFrame';
import { SafeZoneOverlay } from './components/SafeZoneOverlay';

export interface ReelCompositionProps {
  project: ReelProject;
  showSafeZone?: boolean;
  videoSrcOverride?: string;
  mediaBaseUrl?: string;
}

export interface ContiguousMediaRun {
  id: string;
  startSec: number;
  endSec: number;
  sourceStartSec: number;
  sourceEndSec: number;
  segments: TimelineSegment[];
}

function resolveMediaUrl(url: string | undefined, mediaBaseUrl?: string): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  if (mediaBaseUrl && url.startsWith('/')) {
    return `${mediaBaseUrl}${url}`;
  }
  return url;
}

/**
 * Merges consecutive segments whose source timestamps flow continuously into a single
 * uninterrupted <OffthreadVideo> element so video + original audio NEVER stutter or hang on cuts.
 */
export function buildContiguousMediaRuns(segments: TimelineSegment[]): ContiguousMediaRun[] {
  const runs: ContiguousMediaRun[] = [];
  for (const seg of segments) {
    const prev = runs[runs.length - 1];
    const isContiguousTimeline = prev && Math.abs(seg.startSec - prev.endSec) <= 0.05;
    const isContiguousSource = prev && Math.abs(seg.sourceStartSec - prev.sourceEndSec) <= 0.05;
    const prevRate = prev?.segments[0]?.playbackRate ?? 1;
    const currRate = seg.playbackRate ?? 1;
    const prevMuted = Boolean(prev?.segments[0]?.muted);
    const currMuted = Boolean(seg.muted);
    const prevVol = prev?.segments[0]?.volume ?? 1;
    const currVol = seg.volume ?? 1;
    const sameClipAudioSpeed =
      Math.abs(prevRate - currRate) <= 0.001 &&
      prevMuted === currMuted &&
      Math.abs(prevVol - currVol) <= 0.001;

    if (prev && isContiguousTimeline && isContiguousSource && sameClipAudioSpeed) {
      prev.endSec = seg.endSec;
      prev.sourceEndSec = seg.sourceEndSec;
      prev.segments.push(seg);
    } else {
      runs.push({
        id: `run-${seg.id}`,
        startSec: seg.startSec,
        endSec: seg.endSec,
        sourceStartSec: seg.sourceStartSec,
        sourceEndSec: seg.sourceEndSec,
        segments: [seg],
      });
    }
  }
  return runs;
}

const ContinuousMediaRunView: React.FC<{
  run: ContiguousMediaRun;
  runFromFrame: number;
  videoUrl: string;
  project: ReelProject;
}> = ({ run, runFromFrame, videoUrl, project }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const currentSec = (runFromFrame + frame) / fps;
  const activeSeg =
    run.segments.find((s) => currentSec >= s.startSec - 0.001 && currentSec < s.endSec) ||
    run.segments[run.segments.length - 1];

  const motion = activeSeg?.runtimeMotion;
  const isFullscreenVisual =
    activeSeg?.type === 'motion_highlight' && motion?.mode === 'fullscreen';
  const isSplitPip =
    activeSeg?.type === 'motion_highlight' && motion?.mode === 'split_pip';

  const segStartFrame = Math.round((activeSeg?.startSec ?? run.startSec) * fps);
  const segDurFrames = Math.max(
    1,
    Math.round(((activeSeg?.endSec ?? run.endSec) - (activeSeg?.startSec ?? run.startSec)) * fps)
  );
  const localFrame = Math.max(0, runFromFrame + frame - segStartFrame);

  const cam = computeSegmentCameraTransform(
    localFrame,
    segDurFrames,
    activeSeg?.zoomFrom ?? 1.0,
    activeSeg?.zoomTo ?? 1.07,
    activeSeg?.panXFrom ?? 0,
    activeSeg?.panXTo ?? 0,
    isSplitPip,
    activeSeg?.panYFrom ?? 0,
    activeSeg?.panYTo ?? 0,
    activeSeg?.rotateDegFrom ?? 0,
    activeSeg?.rotateDegTo ?? 0
  );
  const cssGrade = buildCssFilterForVisualEffect(
    activeSeg?.runtimeEffect || project.style.runtimeEffectRecipe
  );

  const playbackRate = Math.max(0.5, Math.min(2, activeSeg?.playbackRate ?? 1));
  const clipMuted = Boolean(activeSeg?.muted);
  const clipVolume = clipMuted ? 0 : Math.max(0, Math.min(2, activeSeg?.volume ?? 1));
  const flipScaleX = activeSeg?.flipH ? -1 : 1;

  const sourceStartFrame = Math.max(0, Math.round(run.sourceStartSec * fps));
  const sourceEndFrame = Math.max(
    sourceStartFrame + 1,
    Math.round(run.sourceEndSec * fps)
  );

  return (
    <AbsoluteFill
      style={
        isSplitPip
          ? {
              top: '55%',
              height: '45%',
              left: '40px',
              right: '40px',
              width: 'auto',
              borderRadius: '54px 54px 0 0',
              overflow: 'hidden',
              boxShadow: '0 -12px 45px rgba(0, 0, 0, 0.28)',
            }
          : {
              transform: `scale(${!isFullscreenVisual ? cam.scale * flipScaleX : flipScaleX}, ${
                !isFullscreenVisual ? cam.scale : 1
              }) translate(${!isFullscreenVisual ? cam.panX : 0}px, ${
                !isFullscreenVisual ? cam.panY : 0
              }px) rotate(${!isFullscreenVisual ? cam.rotateDeg : 0}deg)`,
              transformOrigin: '50% 42%',
              opacity: !isFullscreenVisual ? 1 : 0,
              filter: !isFullscreenVisual ? cssGrade : 'none',
              pointerEvents: !isFullscreenVisual ? 'auto' : 'none',
            }
      }
    >
      <OffthreadVideo
        src={videoUrl}
        startFrom={sourceStartFrame}
        endAt={sourceEndFrame}
        playbackRate={playbackRate}
        muted={clipMuted}
        volume={() => clipVolume}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          filter: isSplitPip ? cssGrade : undefined,
          transform: isSplitPip
            ? `scale(${cam.scale * flipScaleX}, ${cam.scale}) translate(${cam.panX}px, ${cam.panY}px) rotate(${cam.rotateDeg}deg)`
            : undefined,
          transformOrigin: '50% 45%',
        }}
      />
      {!isFullscreenVisual && (
        <AbsoluteFill
          style={{
            background:
              'linear-gradient(180deg, rgba(0,0,0,0.12) 0%, rgba(0,0,0,0) 36%, rgba(0,0,0,0.44) 85%, rgba(0,0,0,0.62) 100%)',
            pointerEvents: 'none',
          }}
        />
      )}
    </AbsoluteFill>
  );
};

export const ReelComposition: React.FC<ReelCompositionProps> = ({
  project,
  showSafeZone = false,
  videoSrcOverride,
  mediaBaseUrl,
}) => {
  const { fps } = useVideoConfig();
  const resolvedVideoUrl = videoSrcOverride || project.videoUrl;
  const bgmUrl = resolveMediaUrl(project.customBgmUrl, mediaBaseUrl);

  const mediaRuns = useMemo(
    () => buildContiguousMediaRuns(project.segments),
    [project.segments]
  );

  // Auto-duck AI-composed BGM under speech, swell cleanly during fullscreen motion highlights
  const getBgmVolume = (frame: number) => {
    const sec = frame / fps;
    const activeSeg = project.segments.find((s) => sec >= s.startSec && sec < s.endSec);
    const base = project.style.bgmVolume;
    if (
      activeSeg?.type === 'motion_highlight' &&
      activeSeg.runtimeMotion?.mode === 'fullscreen'
    ) {
      return Math.min(0.36, base * 1.45);
    }
    return base;
  };

  const isServerRendering = getRemotionEnvironment().isRendering;
  const premountFrames = isServerRendering ? 0 : Math.round(fps * 0.75);

  return (
    <AbsoluteFill style={{ backgroundColor: '#0A0A0C' }}>
      {project.style.bgmEnabled && bgmUrl && (
        <Audio src={bgmUrl} volume={getBgmVolume} loop />
      )}

      {/* LAYER 1 (zIndex 5): Fullscreen & Split-PiP AI Motion Graphics + Vector Illustrations */}
      {project.segments.map((segment) => {
        const motion = segment.runtimeMotion;
        const hasMotionBackdrop =
          segment.type === 'motion_highlight' &&
          motion &&
          (motion.mode === 'fullscreen' || motion.mode === 'split_pip');

        if (!hasMotionBackdrop || !motion) return null;

        const from = Math.max(0, Math.round(segment.startSec * fps));
        const durationInFrames = Math.max(
          1,
          Math.round((segment.endSec - segment.startSec) * fps)
        );

        return (
          <Sequence
            key={`bg-${segment.id}`}
            from={from}
            durationInFrames={durationInFrames}
            style={{ zIndex: 5 }}
          >
            <RuntimeMotionFrame
              id={segment.id}
              motion={motion}
              style={project.style}
              splitPip={motion.mode === 'split_pip'}
              mediaBaseUrl={mediaBaseUrl}
            />
          </Sequence>
        );
      })}

      {/* LAYER 2 (zIndex 12): Uninterrupted Video + Original Audio Runs (zero remount stutters) */}
      {resolvedVideoUrl &&
        mediaRuns.map((run, rIdx) => {
          const from = Math.max(0, Math.round(run.startSec * fps));
          const durationInFrames = Math.max(
            1,
            Math.round((run.endSec - run.startSec) * fps)
          );
          return (
            <Sequence
              key={run.id}
              from={from}
              durationInFrames={durationInFrames}
              premountFor={rIdx > 0 ? premountFrames : 0}
              style={{ zIndex: 12 }}
            >
              <ContinuousMediaRunView
                run={run}
                runFromFrame={from}
                videoUrl={resolvedVideoUrl}
                project={project}
              />
            </Sequence>
          );
        })}

      {/* LAYER 3 (zIndex 25): Foreground Overlay Motion, Captions, Runtime Transitions & Open-Source SFX */}
      {(() => {
        const fx = project.style.runtimeEffectRecipe;
        const vig = Math.max(0, Math.min(0.45, fx?.vignetteStrength ?? 0.18));
        if (vig <= 0.02 && !fx?.edgeGlowColor) return null;
        return (
          <AbsoluteFill
            style={{
              zIndex: 22,
              pointerEvents: 'none',
              background:
                vig > 0.02
                  ? `radial-gradient(circle at 50% 48%, rgba(0,0,0,0) 42%, rgba(6,6,12,${vig.toFixed(
                      3
                    )}) 100%)`
                  : undefined,
              boxShadow: fx?.edgeGlowColor
                ? `inset 0 0 90px ${fx.edgeGlowColor}38`
                : undefined,
            }}
          />
        );
      })()}

      {project.segments.map((segment) => {
        const from = Math.max(0, Math.round(segment.startSec * fps));
        const durationInFrames = Math.max(
          1,
          Math.round((segment.endSec - segment.startSec) * fps)
        );
        const sfxUrl = resolveMediaUrl(segment.customSfxUrl, mediaBaseUrl);
        const motion = segment.runtimeMotion;
        const isFullscreenMotion =
          segment.type === 'motion_highlight' && motion?.mode === 'fullscreen';
        const isSplitPip =
          segment.type === 'motion_highlight' && motion?.mode === 'split_pip';
        const isOverlayMotion = Boolean(
          segment.type === 'motion_highlight' && motion && motion.mode === 'overlay'
        );
        const transitionKind = segment.runtimeTransition?.kind || segment.transitionIn || 'none';
        const transitionFrames = Math.max(
          4,
          Math.min(8, Math.round(segment.runtimeTransition?.durationFrames ?? 6))
        );

        return (
          <Sequence
            key={`fg-${segment.id}`}
            from={from}
            durationInFrames={durationInFrames}
            style={{ zIndex: 25, pointerEvents: 'none' }}
          >
            <AbsoluteFill style={{ pointerEvents: 'none' }}>
              {isOverlayMotion && motion && (
                <RuntimeMotionFrame
                  id={segment.id}
                  motion={motion}
                  style={project.style}
                  splitPip={false}
                  mediaBaseUrl={mediaBaseUrl}
                />
              )}

              {segment.words.length > 0 && (
                <KineticCaptionLayer
                  words={segment.words}
                  segmentStartSec={segment.startSec}
                  style={project.style}
                  splitPip={Boolean(isSplitPip)}
                  fullscreenMotion={Boolean(isFullscreenMotion)}
                  fullscreenBgColor={motion?.bgColor}
                  animationOverride={segment.captionAnimation}
                />
              )}

              {transitionKind !== 'none' && (
                <Sequence durationInFrames={Math.min(durationInFrames, transitionFrames + 1)}>
                  <RuntimeEffectOverlay
                    transition={segment.runtimeTransition}
                    fallbackType={segment.transitionIn}
                    primaryAccent={project.style.primaryAccent}
                    secondaryAccent={project.style.secondaryAccent}
                  />
                </Sequence>
              )}

              {project.style.sfxEnabled && sfxUrl && (
                <Audio
                  src={sfxUrl}
                  volume={Math.min(0.85, Math.max(0.32, project.style.sfxVolume ?? 0.42))}
                />
              )}
            </AbsoluteFill>
          </Sequence>
        );
      })}

      <OverlayTrackLayer items={project.overlayItems} />

      {showSafeZone && <SafeZoneOverlay />}
    </AbsoluteFill>
  );
};
