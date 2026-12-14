import React from 'react';
import {
  AbsoluteFill,
  Audio,
  OffthreadVideo,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { ReelProject, TimelineSegment } from '../types/timeline';
import { KineticCaptionLayer } from './components/KineticCaptionLayer';
import { LightSweepTransition } from './components/LightSweepTransition';
import { SafeZoneOverlay } from './components/SafeZoneOverlay';
import { WhiteCardRenderer } from './components/WhiteCardRenderer';

export interface ReelCompositionProps {
  project: ReelProject;
  showSafeZone?: boolean;
  /** Server render uses absolute/local URL, browser uses /media/... */
  videoSrcOverride?: string;
}

const SegmentView: React.FC<{
  segment: TimelineSegment;
  videoUrl: string;
  project: ReelProject;
}> = ({ segment, videoUrl, project }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const sourceStartFrame = Math.max(0, Math.round(segment.sourceStartSec * fps));
  const sourceEndFrame = Math.max(
    sourceStartFrame + 1,
    Math.round(segment.sourceEndSec * fps)
  );

  const zoomFrom = segment.zoomFrom ?? 1.0;
  const zoomTo = segment.zoomTo ?? 1.05;
  const scale = interpolate(frame, [0, Math.max(durationInFrames, 1)], [zoomFrom, zoomTo], {
    extrapolateRight: 'clamp',
  });

  const sfxFile =
    segment.sfxIn === 'whoosh'
      ? staticFile('sfx/whoosh.wav')
      : segment.sfxIn === 'pop'
      ? staticFile('sfx/pop.wav')
      : segment.sfxIn === 'shutter'
      ? staticFile('sfx/shutter.wav')
      : segment.sfxIn === 'whoosh_pop'
      ? staticFile('sfx/whoosh_pop.wav')
      : null;

  return (
    <AbsoluteFill style={{ backgroundColor: '#0A0A0C' }}>
      {/* Original Video + Audio Layer (always runs so voice continues smoothly over white cards) */}
      {videoUrl && (
        <AbsoluteFill
          style={{
            transform: `scale(${segment.type === 'a_roll' ? scale : 1})`,
            transformOrigin: '50% 42%',
            opacity: segment.type === 'a_roll' ? 1 : 0,
          }}
        >
          <OffthreadVideo
            src={videoUrl}
            startFrom={sourceStartFrame}
            endAt={sourceEndFrame}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
            }}
          />
          {/* Subtle bottom contrast gradient so white kinetic captions always pop cleanly */}
          {segment.type === 'a_roll' && (
            <AbsoluteFill
              style={{
                background:
                  'linear-gradient(180deg, rgba(0,0,0,0.08) 0%, rgba(0,0,0,0) 40%, rgba(0,0,0,0.42) 85%, rgba(0,0,0,0.6) 100%)',
                pointerEvents: 'none',
              }}
            />
          )}
        </AbsoluteFill>
      )}

      {/* White Motion-Graphics Card or A-Roll Kinetic Captions */}
      {segment.type === 'white_card' && segment.cardData ? (
        <WhiteCardRenderer card={segment.cardData} style={project.style} />
      ) : (
        <KineticCaptionLayer
          words={segment.words}
          segmentStartSec={segment.startSec}
          style={project.style}
        />
      )}

      {/* Entry Transition Flash / Sweep */}
      {segment.transitionIn !== 'none' && (
        <LightSweepTransition type={segment.transitionIn} />
      )}

      {/* Transition SFX */}
      {project.style.sfxEnabled && sfxFile && (
        <Audio src={sfxFile} volume={project.style.sfxVolume} />
      )}
    </AbsoluteFill>
  );
};

export const ReelComposition: React.FC<ReelCompositionProps> = ({
  project,
  showSafeZone = false,
  videoSrcOverride,
}) => {
  const { fps } = useVideoConfig();
  const resolvedVideoUrl = videoSrcOverride || project.videoUrl;

  return (
    <AbsoluteFill style={{ backgroundColor: '#0A0A0C' }}>
      {/* Background subtle lo-fi beat ducked under voice */}
      {project.style.bgmEnabled && (
        <Audio
          src={staticFile('sfx/lofi_beat.wav')}
          volume={project.style.bgmVolume}
          loop
        />
      )}

      {project.segments.map((segment) => {
        const from = Math.max(0, Math.round(segment.startSec * fps));
        const durationInFrames = Math.max(
          1,
          Math.round((segment.endSec - segment.startSec) * fps)
        );
        return (
          <Sequence key={segment.id} from={from} durationInFrames={durationInFrames}>
            <SegmentView
              segment={segment}
              videoUrl={resolvedVideoUrl}
              project={project}
            />
          </Sequence>
        );
      })}

      {showSafeZone && <SafeZoneOverlay />}
    </AbsoluteFill>
  );
};
