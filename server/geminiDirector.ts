import fs from 'fs';
import path from 'path';
import {
  CaptionMode,
  CustomBgmSpec,
  ReelProject,
  StyleDNA,
  TimelineSegment,
} from '../src/types/timeline';
import { composeCustomBgm } from './customAudioSynth';
import { callSingleGeminiModel } from './geminiConfig';
import { extractSpeechWindowsFromWav, SilenceGap } from './mediaProcessor';
import {
  fetchNanoBananaMotionImageAsset,
  fetchOpenSourceBrollVideoAsset,
  fetchRealBgmAsset,
  fetchRealSfxAsset,
} from './realMediaFetcher';
import {
  generateCaptionsTimelineFromAudio,
  generateRuntimeMotionScenesCore,
} from './serverlessDirector';

export async function callGeminiWithRetry(
  apiKey: string,
  _primaryModel: string,
  bodyObj: any,
  _fallbackChain?: string[],
  timeoutMs = 24000
): Promise<any> {
  return callSingleGeminiModel(apiKey, bodyObj, timeoutMs);
}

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
  imageQueries: Map<string, string> = new Map(),
  videoQueries: Map<string, string> = new Map()
): Promise<void> {
  return generateRuntimeMotionScenesCore(
    apiKey,
    segments,
    briefs,
    style,
    imageQueries,
    videoQueries,
    async (prompt, mode, spokenContext) =>
      fetchNanoBananaMotionImageAsset({
        prompt,
        spokenContext,
        aspectRatio: mode === 'fullscreen' ? '9:16' : '1:1',
        paletteColors: {
          bg: style.cardBgColor,
          primary: style.primaryAccent,
          secondary: style.secondaryAccent,
        },
        colorGrade: style.runtimeEffectRecipe?.colorGrade,
      }),
    async (videoQuery, seed) => fetchOpenSourceBrollVideoAsset(videoQuery, seed)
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
  const vidQueriesMap = new Map(Object.entries(stage1.motionVideoQueries));
  const sfxQueriesMap = new Map(Object.entries(stage1.sfxQueries));

  await generateRuntimeMotionScenes(
    apiKey,
    project.segments,
    briefsMap,
    project.style,
    imgQueriesMap,
    vidQueriesMap
  );

  const audioDir = path.resolve(process.cwd(), 'uploads', 'audio');
  fs.mkdirSync(audioDir, { recursive: true });

  // Open-Source Background Music (with clean offline fallback if network is unavailable)
  const customBgmSpec: CustomBgmSpec = project.customBgmSpec!;
  if (project.style.bgmEnabled !== false) {
    const bgmMood =
      project.style.bgmMoodHint || customBgmSpec.moodLabel || 'chill hip hop lofi';
    const realBgm = await fetchRealBgmAsset(bgmMood, input.projectId);
    if (realBgm) {
      project.customBgmUrl = realBgm.url;
    } else {
      const bgmFile = composeCustomBgm(
        customBgmSpec,
        path.join(audioDir, `${input.projectId}_bgm.wav`)
      );
      project.customBgmUrl = `/media/audio/${encodeURIComponent(bgmFile)}`;
    }
  }

  // Open-Source SFX per highlight / transition cut matching Reference Audio DNA
  if (project.style.sfxEnabled !== false) {
    await Promise.all(
      project.segments.map(async (seg, i) => {
        const hasTransition =
          (seg.runtimeTransition && seg.runtimeTransition.kind !== 'none') ||
          seg.transitionIn !== 'none';
        const needsSfx = seg.type === 'motion_highlight' || hasTransition;
        if (!needsSfx) return;

        const q =
          sfxQueriesMap.get(seg.id) ||
          project.style.sfxMoodHint ||
          (hasTransition ? 'whoosh transition sweep' : 'pop ui click');
        const realSfx = await fetchRealSfxAsset(q, `${input.projectId}_${i}`);
        if (realSfx) {
          seg.customSfxUrl = realSfx.url;
        }
      })
    );
  }

  return project;
}
