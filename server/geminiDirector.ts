import fs from 'fs';
import path from 'path';
import {
  CaptionMode,
  CustomBgmSpec,
  CustomSfxSpec,
  ReelProject,
  StyleDNA,
  TimelineSegment,
} from '../src/types/timeline';
import { composeCustomBgm, synthesizeCustomSfx } from './customAudioSynth';
import { extractSpeechWindowsFromWav, SilenceGap } from './mediaProcessor';
import {
  fetchMotionGraphicPhotoAsset,
  fetchRealBgmAsset,
  fetchRealSfxAsset,
} from './realMediaFetcher';
import {
  callGeminiWithRetry,
  generateCaptionsTimelineFromAudio,
  generateRuntimeMotionScenesCore,
} from './serverlessDirector';

export { callGeminiWithRetry };

interface GeminiDirectorInput {
  projectId: string;
  title: string;
  videoUrl: string;
  sourceVideoPath: string;
  audioWavPath: string;
  durationSec: number;
  languageId: string;
  customLanguageName?: string;
  captionMode: CaptionMode;
  style: StyleDNA;
  editingStyleId?: string;
  removeSilences: boolean;
  silences: SilenceGap[];
}

export async function generateRuntimeMotionScenes(
  apiKey: string,
  segments: TimelineSegment[],
  briefs: Map<string, string>,
  style: StyleDNA,
  imageQueries: Map<string, string> = new Map()
): Promise<void> {
  return generateRuntimeMotionScenesCore(
    apiKey,
    segments,
    briefs,
    style,
    imageQueries,
    (q) => fetchMotionGraphicPhotoAsset(q)
  );
}

export async function generateCaptionEditWithGemini(
  input: GeminiDirectorInput
): Promise<ReelProject> {
  const audioBuffer = fs.readFileSync(input.audioWavPath);
  const audioBase64 = audioBuffer.toString('base64');
  const speechWindows = extractSpeechWindowsFromWav(input.audioWavPath);

  const stage1 = await generateCaptionsTimelineFromAudio({
    projectId: input.projectId,
    title: input.title,
    audioBase64,
    mimeType: 'audio/wav',
    durationSec: input.durationSec,
    speechWindows,
    silences: input.silences,
    languageId: input.languageId,
    customLanguageName: input.customLanguageName,
    captionMode: input.captionMode,
    style: input.style,
    editingStyleId: input.editingStyleId,
    removeSilences: input.removeSilences,
  });

  const apiKey = process.env.GEMINI_API_KEY!;
  const project = stage1.project;
  project.videoUrl = input.videoUrl;
  project.sourceVideoPath = input.sourceVideoPath;

  const briefsMap = new Map(Object.entries(stage1.motionBriefs));
  const imgQueriesMap = new Map(Object.entries(stage1.motionImageQueries));
  const sfxQueriesMap = new Map(Object.entries(stage1.sfxQueries));

  await generateRuntimeMotionScenes(
    apiKey,
    project.segments,
    briefsMap,
    project.style,
    imgQueriesMap
  );

  // Local Express disk audio synthesis & caching
  const audioDir = path.resolve(process.cwd(), 'uploads', 'audio');
  fs.mkdirSync(audioDir, { recursive: true });

  const customBgmSpec: CustomBgmSpec = project.customBgmSpec!;
  const realBgm = await fetchRealBgmAsset(
    customBgmSpec.moodLabel || 'chill hip hop lofi',
    input.projectId
  );
  if (realBgm) {
    project.customBgmUrl = realBgm.url;
  } else {
    const bgmFile = composeCustomBgm(
      customBgmSpec,
      path.join(audioDir, `${input.projectId}_bgm.wav`)
    );
    project.customBgmUrl = `/media/audio/${encodeURIComponent(bgmFile)}`;
  }

  await Promise.all(
    project.segments.map(async (seg, i) => {
      const needsSfx = seg.type === 'motion_highlight' || seg.transitionIn !== 'none';
      if (!needsSfx) return;
      const q =
        sfxQueriesMap.get(seg.id) ||
        (seg.transitionIn !== 'none' ? 'whoosh air transition' : 'subtle pop click');
      const realSfx = await fetchRealSfxAsset(q, `${input.projectId}_${i}`);
      if (realSfx) {
        seg.customSfxUrl = realSfx.url;
        return;
      }
      const fallbackSfxSpec: CustomSfxSpec = seg.customSfxSpec || {
        kind: seg.transitionIn !== 'none' ? 'noise_sweep' : 'tone_pop',
        startFreqHz: 520,
        endFreqHz: 180,
        durationMs: 260,
      };
      const sfxFile = synthesizeCustomSfx(
        fallbackSfxSpec,
        path.join(audioDir, `${input.projectId}_sfx_${i}.wav`)
      );
      seg.customSfxUrl = `/media/audio/${encodeURIComponent(sfxFile)}`;
    })
  );

  return project;
}
