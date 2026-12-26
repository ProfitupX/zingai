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
import { extractSpeechWindowsFromWav, SilenceGap } from './mediaProcessor';
import {
  fetchMotionGraphicPhotoAsset,
  fetchRealBgmAsset,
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

  await generateRuntimeMotionScenes(
    apiKey,
    project.segments,
    briefsMap,
    project.style,
    imgQueriesMap
  );

  // Local Express disk audio synthesis & open-source BGM caching (transitions & beat SFX disabled)
  const audioDir = path.resolve(process.cwd(), 'uploads', 'audio');
  fs.mkdirSync(audioDir, { recursive: true });

  const customBgmSpec: CustomBgmSpec = project.customBgmSpec!;
  if (project.style.bgmEnabled !== false) {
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
  }

  project.style.preferredTransition = 'none';
  project.style.sfxEnabled = false;
  project.segments = project.segments.map((seg) => ({
    ...seg,
    transitionIn: 'none',
    customSfxUrl: undefined,
    customSfxSpec: undefined,
  }));

  return project;
}
