import { CaptionMode, ReelProject, StyleDNA, TimelineSegment } from '../types/timeline';
import { apiUrl, parseApiJson } from './apiClient';
import {
  extractBrowserAudioForAi,
  hydrateProjectBrowserAudio,
} from './browserAudioPipeline';
import { buildStyledVectorFallback } from './motionFallback';

export interface ServerlessAnalyzeParams {
  file: File | Blob;
  title?: string;
  projectId?: string;
  languageId: string;
  customLanguageName?: string;
  captionMode: CaptionMode;
  editingStyleId: string;
  style: StyleDNA;
  removeSilences: boolean;
}

/**
 * Pure Vercel-compatible analysis flow:
 * 1. Extract lightweight 12kHz WAV + silence windows in browser (< 2 MB).
 * 2. Call /api/captions for Stage 1 ASR + editorial cuts + typography.
 * 3. Call /api/motion for Stage 2 bespoke HTML/CSS/SVG + CORS-safe inline photo scenes.
 * 4. Synthesize bespoke BGM & SFX WAV blobs directly in browser Web Audio.
 */
export async function analyzeVideoWithServerlessPipeline(
  params: ServerlessAnalyzeParams
): Promise<ReelProject> {
  const {
    file,
    title,
    projectId,
    languageId,
    customLanguageName,
    captionMode,
    editingStyleId,
    style,
    removeSilences,
  } = params;

  const extracted = await extractBrowserAudioForAi(file);
  const resolvedTitle =
    title ||
    (file instanceof File && file.name
      ? file.name.replace(/\.[^.]+$/, '')
      : 'ZingAI Reel');

  const capRes = await fetch(apiUrl('/api/captions'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      projectId,
      title: resolvedTitle,
      audioBase64: extracted.audioBase64,
      mimeType: extracted.mimeType,
      durationSec: extracted.durationSec,
      speechWindows: extracted.speechWindows,
      silences: extracted.silences,
      languageId,
      customLanguageName: customLanguageName?.trim() || undefined,
      captionMode,
      editingStyleId,
      style,
      removeSilences,
    }),
  });

  const capData = await parseApiJson<{
    project: ReelProject;
    motionBriefs?: Record<string, string>;
    motionImageQueries?: Record<string, string>;
  }>(capRes, 'Video analysis failed');

  let finalProject: ReelProject = {
    ...capData.project,
    videoUrl: URL.createObjectURL(file),
    sourceVideoPath: '',
  };

  const motionSegs = finalProject.segments.filter((s) => s.type === 'motion_highlight');
  if (motionSegs.length > 0) {
    try {
      const motionRes = await fetch(apiUrl('/api/motion'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          segments: motionSegs,
          briefs: capData.motionBriefs || {},
          imageQueries: capData.motionImageQueries || {},
          style: finalProject.style,
        }),
      });
      if (motionRes.ok) {
        const motionData = await parseApiJson<{
          scenesById?: Record<string, TimelineSegment['runtimeMotion']>;
        }>(motionRes, 'Motion scene generation failed');
        const scenesById = motionData.scenesById || {};
        finalProject = {
          ...finalProject,
          segments: finalProject.segments.map((seg) =>
            scenesById[seg.id] ? { ...seg, runtimeMotion: scenesById[seg.id] } : seg
          ),
        };
      }
    } catch {
      // Fall through to client styled vector guarantees below so zero motion cards are blank
    }

    // Guarantee EVERY motion_highlight beat has vibrant HTML+SVG+CSS animations even if Stage 2 hiccupped
    let fallbackSeed = 0;
    finalProject = {
      ...finalProject,
      segments: finalProject.segments.map((seg) => {
        if (
          seg.type === 'motion_highlight' &&
          (!seg.runtimeMotion?.html || !seg.runtimeMotion?.css)
        ) {
          const built = buildStyledVectorFallback({
            label:
              seg.runtimeMotion?.label ||
              seg.words
                .slice(0, 3)
                .map((w) => w.text)
                .join(' ') ||
              'Key Highlight',
            spokenText: seg.words.map((w) => w.text).join(' '),
            mode: seg.runtimeMotion?.mode || 'split_pip',
            style: finalProject.style,
            variantSeed: fallbackSeed++,
          });
          return { ...seg, runtimeMotion: built };
        }
        return seg;
      }),
    };
  }

  return hydrateProjectBrowserAudio(finalProject);
}
