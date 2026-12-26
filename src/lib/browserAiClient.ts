import { CaptionMode, ReelProject, StyleDNA, TimelineSegment } from '../types/timeline';
import { apiUrl, parseApiJson } from './apiClient';
import {
  extractBrowserAudioForAi,
  hydrateProjectBrowserAudio,
} from './browserAudioPipeline';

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
      // Keep Stage 1 captions & motion placeholders if optional Stage 2 call hiccups
    }
  }

  return hydrateProjectBrowserAudio(finalProject);
}
