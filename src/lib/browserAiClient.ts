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
 * Extracts 4 compact 360x640 JPEG frames in-browser and sends them to /api/style/extract
 * so any SaaS user on Vercel (mobile or laptop) can clone a custom Reference Reel style.
 */
export async function extractReferenceStyleInBrowser(file: File): Promise<StyleDNA> {
  const objUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('Could not read reference video frames.'));
      video.src = objUrl;
      video.load();
    });

    const dur = Math.max(1, video.duration || 10);
    const ratios = [0.15, 0.38, 0.62, 0.84];
    const canvas = document.createElement('canvas');
    canvas.width = 360;
    canvas.height = 640;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    const framesBase64: string[] = [];
    for (const r of ratios) {
      const targetSec = Math.max(0.05, Math.min(dur - 0.1, dur * r));
      await new Promise<void>((resolve) => {
        const done = () => {
          video.removeEventListener('seeked', done);
          clearTimeout(t);
          resolve();
        };
        const t = window.setTimeout(done, 1000);
        video.addEventListener('seeked', done);
        video.currentTime = targetSec;
      });
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
      const b64 = dataUrl.split(',')[1];
      if (b64) framesBase64.push(b64);
    }

    const res = await fetch(apiUrl('/api/style/extract'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ framesBase64 }),
    });
    const data = await parseApiJson<{ style: StyleDNA }>(
      res,
      'Failed to extract reference video style'
    );
    return data.style;
  } finally {
    video.removeAttribute('src');
    URL.revokeObjectURL(objUrl);
  }
}

/**
 * Pure Vercel-compatible analysis flow (2 lightweight AI calls + fast real photo/B-roll lookup):
 * 1. Extract 12kHz WAV + silence windows natively in browser (< 2 MB).
 * 2. Call /api/captions for Verbatim Romanized ASR + Editorial Cuts + Template picks.
 * 3. Call /api/motion to craft bespoke AI motion graphics (HTML/SVG/CSS) + blended real Photos.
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
  const bgmMood = finalProject.customBgmSpec?.moodLabel || 'chill lofi instrumental';

  const fetchOpenSourceBgmUrl = async (): Promise<string | undefined> => {
    if (finalProject.style.bgmEnabled === false || finalProject.customBgmUrl) {
      return finalProject.customBgmUrl;
    }
    try {
      const bgmRes = await fetch(
        apiUrl(
          `/api/bgm?mood=${encodeURIComponent(bgmMood)}&seed=${encodeURIComponent(finalProject.id)}`
        )
      );
      if (bgmRes.ok) {
        const bgmData = await parseApiJson<{ bgmUrl?: string }>(
          bgmRes,
          'Open-source BGM lookup failed'
        );
        return bgmData.bgmUrl || undefined;
      }
    } catch {
      // Fallback handled cleanly below by hydrateProjectBrowserAudio
    }
    return undefined;
  };

  const fetchMotionScenes = async (): Promise<Record<string, TimelineSegment['runtimeMotion']>> => {
    if (motionSegs.length === 0) return {};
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
        }>(motionRes, 'Visual media lookup failed');
        return motionData.scenesById || {};
      }
    } catch {
      // Populate clean local visual fallback below
    }
    return {};
  };

  const [resolvedBgmUrl, scenesById] = await Promise.all([
    fetchOpenSourceBgmUrl(),
    fetchMotionScenes(),
  ]);

  if (resolvedBgmUrl) {
    finalProject = {
      ...finalProject,
      customBgmUrl: resolvedBgmUrl,
    };
  }

  if (motionSegs.length > 0) {
    if (Object.keys(scenesById).length > 0) {
      finalProject = {
        ...finalProject,
        segments: finalProject.segments.map((seg) =>
          scenesById[seg.id] ? { ...seg, runtimeMotion: scenesById[seg.id] } : seg
        ),
      };
    }

    let fallbackSeed = 0;
    finalProject = {
      ...finalProject,
      segments: finalProject.segments.map((seg) => {
        if (
          seg.type === 'motion_highlight' &&
          !seg.runtimeMotion?.aiScene &&
          (!seg.runtimeMotion?.html || !seg.runtimeMotion?.css)
        ) {
          const built = buildStyledVectorFallback({
            label:
              seg.runtimeMotion?.headline ||
              seg.runtimeMotion?.label ||
              seg.words
                .slice(0, 3)
                .map((w) => w.text)
                .join(' ') ||
              'Key Highlight',
            spokenText:
              seg.runtimeMotion?.subline || seg.words.map((w) => w.text).join(' '),
            mode: seg.runtimeMotion?.mode || 'split_pip',
            style: finalProject.style,
            variantSeed: fallbackSeed++,
            metricValue: seg.runtimeMotion?.metricValue,
            badgeText: seg.runtimeMotion?.badgeText,
          });
          return { ...seg, runtimeMotion: built };
        }
        return seg;
      }),
    };
  }

  return hydrateProjectBrowserAudio(finalProject);
}
