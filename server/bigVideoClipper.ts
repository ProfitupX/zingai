import { execFile } from 'child_process';
import ffmpegPath from 'ffmpeg-static';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import { v4 as uuidv4 } from 'uuid';
import { CAPTION_TEMPLATES, applyMixStylesToWords } from '../src/types/captionTemplates';
import {
  ClipCandidate,
  ClipFactorySession,
  ClipLengthPreset,
  FolderVideoItem,
  FramingMode,
} from '../src/types/clipFactory';
import { resolveLanguagePreset } from '../src/types/languages';
import { CaptionMode, DEFAULT_STYLE_DNA, ReelProject, StyleDNA } from '../src/types/timeline';
import { callGeminiWithRetry, generateCaptionEditWithGemini } from './geminiDirector';
import {
  SpeechWindow,
  detectSilences,
  extractAudioWav,
  extractSpeechWindowsFromWav,
  probeVideo,
} from './mediaProcessor';

const execFileAsync = promisify(execFile);

const VIDEO_EXTS = new Set(['.mp4', '.mov', '.mkv', '.webm', '.m4v', '.avi']);

function getFfmpeg(): string {
  if (!ffmpegPath) throw new Error('ffmpeg-static binary not found');
  return ffmpegPath;
}

export interface ScanFolderResult {
  resolvedFolder: string;
  matchedFile?: string;
  videos: FolderVideoItem[];
}

/**
 * Scans a local folder (or resolves a pasted file path / stem like ...\scl1) for video files.
 */
export async function scanLocalVideoFolder(rawPath: string): Promise<ScanFolderResult> {
  const cleaned = rawPath.trim().replace(/^["']|["']$/g, '');
  if (!cleaned) {
    throw new Error('Folder path is empty');
  }

  let folderToScan = cleaned;
  let matchedFile: string | undefined;

  if (fs.existsSync(cleaned)) {
    const stat = fs.statSync(cleaned);
    if (stat.isFile()) {
      matchedFile = cleaned;
      folderToScan = path.dirname(cleaned);
    }
  } else {
    // Gracefully resolve paths without extension like C:\...\bigvideoedit\scl1 -> scl1.mp4
    const parent = path.dirname(cleaned);
    const stem = path.basename(cleaned).toLowerCase();
    if (fs.existsSync(parent) && fs.statSync(parent).isDirectory()) {
      folderToScan = parent;
      const entries = fs.readdirSync(parent);
      const found = entries.find((e) => {
        const ext = path.extname(e).toLowerCase();
        return VIDEO_EXTS.has(ext) && path.parse(e).name.toLowerCase() === stem;
      });
      if (found) {
        matchedFile = path.join(parent, found);
      }
    } else {
      throw new Error(`Folder does not exist: ${cleaned}`);
    }
  }

  const dirents = fs.readdirSync(folderToScan, { withFileTypes: true });
  const candidateFiles = dirents
    .filter((d) => d.isFile() && VIDEO_EXTS.has(path.extname(d.name).toLowerCase()))
    .map((d) => path.join(folderToScan, d.name));

  const videos: FolderVideoItem[] = [];
  for (const fullPath of candidateFiles) {
    try {
      const [stat, info] = await Promise.all([fs.promises.stat(fullPath), probeVideo(fullPath)]);
      videos.push({
        name: path.basename(fullPath),
        fullPath,
        sizeBytes: stat.size,
        durationSec: +info.durationSec.toFixed(2),
        width: info.width,
        height: info.height,
        fps: info.fps,
      });
    } catch {
      // Skip unreadable/corrupt file
    }
  }

  videos.sort((a, b) => {
    if (matchedFile && a.fullPath === matchedFile) return -1;
    if (matchedFile && b.fullPath === matchedFile) return 1;
    return b.sizeBytes - a.sizeBytes;
  });

  return { resolvedFolder: folderToScan, matchedFile, videos };
}

const BIG_VIDEO_CLIPS_SCHEMA = {
  type: 'OBJECT',
  required: ['clips'],
  properties: {
    clips: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: [
          'title',
          'hookLine',
          'whyViral',
          'viralScore',
          'topicTag',
          'startSec',
          'endSec',
          'suggestedTemplateId',
        ],
        properties: {
          title: { type: 'STRING' },
          hookLine: { type: 'STRING' },
          whyViral: { type: 'STRING' },
          viralScore: { type: 'INTEGER' },
          topicTag: { type: 'STRING' },
          startSec: { type: 'NUMBER' },
          endSec: { type: 'NUMBER' },
          suggestedTemplateId: {
            type: 'STRING',
            enum: CAPTION_TEMPLATES.map((t) => t.id),
          },
        },
      },
    },
  },
};

function getLengthBounds(preset: ClipLengthPreset): { minSec: number; maxSec: number; hint: string } {
  if (preset === 'short_15_30') {
    return { minSec: 14, maxSec: 32, hint: '15 to 30 seconds each (punchy fast hooks)' };
  }
  if (preset === 'story_30_55') {
    return { minSec: 28, maxSec: 58, hint: '30 to 55 seconds each (complete story explanations)' };
  }
  return {
    minSec: 18,
    maxSec: 55,
    hint: '18 to 55 seconds each — adapt duration naturally to where each complete thought or punchline starts and finishes!',
  };
}

function snapRangeToSpeechBoundaries(
  rawStart: number,
  rawEnd: number,
  durationSec: number,
  windows: SpeechWindow[],
  minSec: number,
  maxSec: number
): { startSec: number; endSec: number } {
  let start = Math.max(0, Math.min(durationSec - minSec, rawStart));
  let end = Math.max(start + minSec, Math.min(durationSec, rawEnd));

  if (end - start > maxSec) {
    end = Math.min(durationSec, start + maxSec);
  }

  if (windows.length > 0) {
    // Snap start cleanly to the start of the speech window if within 1.2s, avoiding cutting mid-sentence
    const nearStartWin = windows.find(
      (w) => Math.abs(w.startSec - start) <= 1.2 || (w.startSec < start && w.endSec > start)
    );
    if (nearStartWin && nearStartWin.startSec <= start + 0.8 && end - nearStartWin.startSec <= maxSec + 3) {
      start = Math.max(0, nearStartWin.startSec - 0.12);
    }

    // Snap end cleanly just after the speech window ends if within 1.5s so final word isn't clipped
    const nearEndWin = [...windows]
      .reverse()
      .find((w) => Math.abs(w.endSec - end) <= 1.5 || (w.startSec < end && w.endSec > end));
    if (nearEndWin && nearEndWin.endSec - start >= minSec - 2 && nearEndWin.endSec - start <= maxSec + 4) {
      end = Math.min(durationSec, nearEndWin.endSec + 0.22);
    }
  }

  return {
    startSec: +start.toFixed(2),
    endSec: +Math.max(start + 8, Math.min(durationSec, end)).toFixed(2),
  };
}

const CHUNK_MAP_SCHEMA = {
  type: 'OBJECT',
  required: ['lines'],
  properties: {
    lines: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['startSec', 'endSec', 'text'],
        properties: {
          startSec: { type: 'NUMBER' },
          endSec: { type: 'NUMBER' },
          text: { type: 'STRING' },
        },
      },
    },
  },
};

interface MappedUtterance {
  startSec: number;
  endSec: number;
  text: string;
}

/**
 * Splits audio into ~85s MP3 chunks so long videos (5-30+ mins) get exact non-drifting
 * spoken sentence timestamps across the entire timeline!
 */
async function buildTimestampedTranscriptMap(
  videoPath: string,
  durationSec: number,
  languageLabel: string,
  tempDir: string,
  workId: string,
  apiKey: string
): Promise<MappedUtterance[]> {
  const chunkDur = 85;
  const chunks: Array<{ idx: number; start: number; dur: number; mp3Path: string }> = [];
  for (let start = 0, idx = 0; start < durationSec - 0.5; start += chunkDur, idx++) {
    const dur = Math.min(chunkDur, durationSec - start);
    chunks.push({
      idx,
      start,
      dur,
      mp3Path: path.join(tempDir, `bigchunk_${workId}_${idx}.mp3`),
    });
  }

  try {
    // Extract all compact 16kHz 32kbps MP3 chunks cleanly via FFmpeg
    await Promise.all(
      chunks.map((ch) =>
        execFileAsync(getFfmpeg(), [
          '-y',
          '-ss',
          ch.start.toFixed(2),
          '-i',
          videoPath,
          '-t',
          ch.dur.toFixed(2),
          '-vn',
          '-ac',
          '1',
          '-ar',
          '16000',
          '-b:a',
          '32k',
          ch.mp3Path,
        ])
      )
    );

    const model = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';
    const perChunkResults = await Promise.all(
      chunks.map(async (ch) => {
        const b64 = fs.readFileSync(ch.mp3Path).toString('base64');
        const prompt = `Listen closely to this ${ch.dur.toFixed(1)}-second audio clip (in Tamil/English/Tanglish).
Transcribe EVERY clearly spoken sentence/line with its exact local startSec and endSec (0.0 to ${ch.dur.toFixed(1)}).
Write Tamil speech naturally in Romanized ${languageLabel} (or English if spoken in English). Skip silent/applause-only gaps.`;

        try {
          const json = await callGeminiWithRetry(apiKey, model, {
            contents: [
              {
                parts: [
                  { inlineData: { mimeType: 'audio/mp3', data: b64 } },
                  { text: prompt },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: 'application/json',
              responseSchema: CHUNK_MAP_SCHEMA,
              thinkingConfig: { thinkingLevel: 'low' },
            },
          });
          const txt = json?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (!txt) return [] as MappedUtterance[];
          const parsed = JSON.parse(txt.replace(/^```json\s*/i, '').replace(/```$/i, '').trim());
          const lines: any[] = Array.isArray(parsed.lines) ? parsed.lines : [];
          return lines
            .filter((l) => l && typeof l.text === 'string' && l.text.trim().length > 0)
            .map((l) => {
              const s = Math.max(0, Math.min(ch.dur - 0.1, Number(l.startSec) || 0));
              const e = Math.max(s + 0.2, Math.min(ch.dur, Number(l.endSec) || s + 1.5));
              return {
                startSec: +(ch.start + s).toFixed(2),
                endSec: +(ch.start + e).toFixed(2),
                text: l.text.trim(),
              };
            });
        } catch {
          return [] as MappedUtterance[];
        }
      })
    );

    return perChunkResults.flat().sort((a, b) => a.startSec - b.startSec);
  } finally {
    for (const ch of chunks) {
      fs.unlink(ch.mp3Path, () => {});
    }
  }
}

export async function analyzeBigVideoForReels(params: {
  sourceFolder: string;
  videoPath: string;
  languageId: string;
  customLanguageName?: string;
  captionMode: CaptionMode;
  framingMode: FramingMode;
  lengthPreset: ClipLengthPreset;
  targetClipCount?: number;
  tempDir: string;
}): Promise<ClipFactorySession> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is missing in .env');

  if (!fs.existsSync(params.videoPath)) {
    throw new Error(`Video file not found: ${params.videoPath}`);
  }

  const probe = await probeVideo(params.videoPath);
  const workId = uuidv4().slice(0, 8);
  fs.mkdirSync(params.tempDir, { recursive: true });
  const wavPath = path.join(params.tempDir, `big_${workId}.wav`);

  try {
    await extractAudioWav(params.videoPath, wavPath);
    const speechWindows = extractSpeechWindowsFromWav(wavPath);

    const lang = resolveLanguagePreset(params.languageId, params.customLanguageName);
    const bounds = getLengthBounds(params.lengthPreset);
    const count =
      params.targetClipCount && params.targetClipCount >= 1
        ? Math.min(10, params.targetClipCount)
        : Math.max(3, Math.min(7, Math.round(probe.durationSec / 65)));

    // Step 1: Time-anchored chunked spoken transcript map (eliminates long-video timestamp drift!)
    const utterances = await buildTimestampedTranscriptMap(
      params.videoPath,
      probe.durationSec,
      lang.label,
      params.tempDir,
      workId,
      apiKey
    );

    const transcriptTimeline =
      utterances.length > 0
        ? utterances
            .map((u) => `[${u.startSec.toFixed(1)}s - ${u.endSec.toFixed(1)}s] ${u.text}`)
            .join('\n')
        : speechWindows
            .map((w, i) => `W${i + 1}[${w.startSec.toFixed(1)}-${w.endSec.toFixed(1)}]`)
            .join(' ');

    const prompt = `You are a Viral Instagram Reels & YouTube Shorts Executive Producer.
Review this EXACT timestamped spoken transcript from a ${probe.durationSec.toFixed(1)}-second video and select the **${count} strongest, self-contained vertical Reels/Shorts clips**.

LANGUAGE FOR TITLES & HOOKS: **${lang.label}** (${lang.promptHint})
CLIP DURATION RULE: Each clip MUST be ${bounds.hint}

EXACT TIMESTAMPED SPOKEN TRANSCRIPT (REAL AUDIO TIMESTAMPS):
${transcriptTimeline}

CRITICAL RULES:
1. Only select time ranges where dense, continuous, meaningful speech ACTUALLY occurs in the transcript above — NEVER include long empty pauses, mic chatter, weak hesitations, or applause endings!
2. Start each clip tightly on the opening hook line and end right after the final takeaway/punchline (NEVER pad with 5-10s of trailing clapping or off-topic filler).
3. Pick ${count} distinct, non-overlapping moments (startSec to endSec aligned strictly to the real spoken lines above so NO sentence is cut in half!).
4. Rank them from HIGHEST viralScore (99) down to lowest — Clip #1 MUST accurately reflect ONLY the exact dialogue spoken between its startSec and endSec!
5. Write "hookLine" and "title" in natural, catchy **${lang.label}** matching what is ACTUALLY said in that clip!
6. Pick a varied "suggestedTemplateId" suited to the mood of each clip.`;

    const model = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';
    const json = await callGeminiWithRetry(apiKey, model, {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.25,
        responseMimeType: 'application/json',
        responseSchema: BIG_VIDEO_CLIPS_SCHEMA,
        thinkingConfig: { thinkingLevel: 'low' },
      },
    });

    const txt = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!txt) throw new Error('Gemini returned empty clip breakdown');

    const parsed = JSON.parse(
      txt.replace(/^```json\s*/i, '').replace(/```$/i, '').trim()
    );
    const rawClips: any[] = Array.isArray(parsed.clips) ? parsed.clips : [];
    if (rawClips.length === 0) {
      throw new Error('No standalone clips were detected in this video');
    }

    // Snap boundaries to speech windows and de-duplicate overlapping ranges
    const accepted: ClipCandidate[] = [];
    const sortedByScore = [...rawClips].sort(
      (a, b) => Number(b.viralScore || 0) - Number(a.viralScore || 0)
    );

    for (const rc of sortedByScore) {
      const snapped = snapRangeToSpeechBoundaries(
        Number(rc.startSec) || 0,
        Number(rc.endSec) || 30,
        probe.durationSec,
        speechWindows,
        bounds.minSec,
        bounds.maxSec
      );

      const overlapsExisting = accepted.some((existing) => {
        const overlap =
          Math.min(existing.endSec, snapped.endSec) -
          Math.max(existing.startSec, snapped.startSec);
        return overlap > 4;
      });
      if (overlapsExisting) continue;

      const tplExists = CAPTION_TEMPLATES.some((t) => t.id === rc.suggestedTemplateId);
      accepted.push({
        id: uuidv4(),
        index: accepted.length + 1,
        title: String(rc.title || `Reel Clip #${accepted.length + 1}`),
        hookLine: String(rc.hookLine || ''),
        whyViral: String(rc.whyViral || 'Strong hook & self-contained takeaway.'),
        viralScore: Math.max(70, Math.min(99, Math.round(Number(rc.viralScore) || 88))),
        topicTag: String(rc.topicTag || 'Highlight'),
        startSec: snapped.startSec,
        endSec: snapped.endSec,
        durationSec: +(snapped.endSec - snapped.startSec).toFixed(2),
        suggestedTemplateId: tplExists ? rc.suggestedTemplateId : 'afterglow_editorial',
        status: 'pending',
      });
    }

    const now = new Date().toISOString();
    return {
      id: uuidv4(),
      createdAt: now,
      updatedAt: now,
      sourceFolder: params.sourceFolder,
      sourceVideoPath: params.videoPath,
      sourceName: path.basename(params.videoPath),
      sourceDurationSec: +probe.durationSec.toFixed(2),
      sourceWidth: probe.width,
      sourceHeight: probe.height,
      languageId: params.languageId,
      customLanguageName: params.customLanguageName,
      captionMode: params.captionMode,
      framingMode: params.framingMode,
      lengthPreset: params.lengthPreset,
      clips: accepted,
    };
  } finally {
    fs.unlink(wavPath, () => {});
  }
}

/**
 * Fast keyframe-seek extraction of a 9:16 1080x1920 H.264 clip from a large (e.g. 4K 1GB) source video.
 */
export async function extractPortraitClipFromBigVideo(
  sourceVideoPath: string,
  outputMp4Path: string,
  startSec: number,
  durationSec: number,
  framingMode: FramingMode,
  fastPace = false
): Promise<void> {
  const paceVideo = fastPace ? ',setpts=PTS/1.07' : '';
  const paceAudio = fastPace ? ',atempo=1.07' : '';

  const vfArgs =
    framingMode === 'landscape_blurred'
      ? [
          '-filter_complex',
          `[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=28:12,eq=brightness=-0.18[bg];[0:v]scale=1080:-2[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1${paceVideo}`,
        ]
      : [
          '-vf',
          `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1${paceVideo}`,
        ];

  await execFileAsync(getFfmpeg(), [
    '-y',
    '-ss',
    startSec.toFixed(3),
    '-i',
    sourceVideoPath,
    '-t',
    durationSec.toFixed(3),
    ...vfArgs,
    '-af',
    `highpass=f=90,afftdn=nf=-22,loudnorm=I=-16:TP=-1.5:LRA=11${paceAudio}`,
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '19',
    '-pix_fmt',
    'yuv420p',
    '-r',
    '30',
    '-c:a',
    'aac',
    '-b:a',
    '160k',
    '-ar',
    '48000',
    '-movflags',
    '+faststart',
    outputMp4Path,
  ]);
}

/**
 * Stitches clean jump-cut intervals into a single unbroken H.264 MP4 so @remotion/player
 * and final export never stall or stutter on multi-cut seeks.
 */
async function stitchCleanRunsToSingleMp4(
  rawClipPath: string,
  smoothClipPath: string,
  runs: Array<{ startSec: number; endSec: number; sourceStartSec: number; sourceEndSec: number }>
): Promise<void> {
  const filters: string[] = [];
  const concatInputs: string[] = [];

  runs.forEach((r, idx) => {
    const s = Math.max(0, r.sourceStartSec);
    const e = Math.max(s + 0.1, r.sourceEndSec);
    const dur = e - s;
    const fadeOutStart = Math.max(0.03, dur - 0.012).toFixed(4);
    filters.push(`[0:v]trim=start=${s.toFixed(3)}:end=${e.toFixed(3)},setpts=PTS-STARTPTS[v${idx}]`);
    filters.push(
      `[0:a]atrim=start=${s.toFixed(3)}:end=${e.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.012,afade=t=out:st=${fadeOutStart}:d=0.012[a${idx}]`
    );
    concatInputs.push(`[v${idx}][a${idx}]`);
  });

  filters.push(`${concatInputs.join('')}concat=n=${runs.length}:v=1:a=1[vout][aout]`);

  await execFileAsync(getFfmpeg(), [
    '-y',
    '-i',
    rawClipPath,
    '-filter_complex',
    filters.join(';'),
    '-map',
    '[vout]',
    '-map',
    '[aout]',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '19',
    '-pix_fmt',
    'yuv420p',
    '-r',
    '30',
    '-c:a',
    'aac',
    '-b:a',
    '160k',
    '-ar',
    '48000',
    '-movflags',
    '+faststart',
    smoothClipPath,
  ]);
}

/**
 * Extracts one proposed clip from the big video and runs the full CaptionGlow AI Director
 * (Tanglish Verbatim ASR + Mixed Typography + Occasional Motion Graphics).
 */
export async function produceClipToReelProject(params: {
  session: ClipFactorySession;
  clip: ClipCandidate;
  uploadsDir: string;
  baseStyle?: StyleDNA;
  templateIdOverride?: string;
  removeSilences?: boolean;
  fastPace?: boolean;
}): Promise<ReelProject> {
  const projectId = uuidv4();
  const clipFilename = `clip-${projectId.slice(0, 8)}.mp4`;
  const clipMp4Path = path.join(params.uploadsDir, clipFilename);
  const audioWavPath = path.join(params.uploadsDir, `${projectId}.wav`);

  const clipDur = Math.max(4, params.clip.endSec - params.clip.startSec);
  await extractPortraitClipFromBigVideo(
    params.session.sourceVideoPath,
    clipMp4Path,
    params.clip.startSec,
    clipDur,
    params.session.framingMode,
    params.fastPace !== false
  );

  const [probe, silences] = await Promise.all([
    probeVideo(clipMp4Path),
    detectSilences(clipMp4Path),
  ]);
  await extractAudioWav(clipMp4Path, audioWavPath);

  const chosenTemplateId = params.templateIdOverride || params.clip.suggestedTemplateId;
  const tpl = CAPTION_TEMPLATES.find((t) => t.id === chosenTemplateId) || CAPTION_TEMPLATES[0];

  const effectiveStyle: StyleDNA = {
    ...(params.baseStyle || DEFAULT_STYLE_DNA),
    ...tpl.patch,
    preferredTransition: 'none',
    bgmEnabled: false,
    sfxEnabled: false,
    id: tpl.id,
    presetName: tpl.name,
  };

  try {
    const project = await generateCaptionEditWithGemini({
      projectId,
      title: params.clip.title,
      videoUrl: `/media/${encodeURIComponent(clipFilename)}`,
      sourceVideoPath: clipMp4Path,
      audioWavPath,
      durationSec: probe.durationSec,
      languageId: params.session.languageId,
      customLanguageName: params.session.customLanguageName,
      captionMode: params.session.captionMode,
      style: effectiveStyle,
      removeSilences: params.removeSilences !== false,
      silences,
    });

    // Apply the chosen template's exact multi-style typography mix cleanly across all segments
    project.segments = project.segments.map((seg) => ({
      ...seg,
      transitionIn: 'none',
      captionAnimation: tpl.patch.captionAnimation,
      words: applyMixStylesToWords(seg.words, tpl),
    }));

    // Stitch multiple jump-cut source runs physically into 1 seamless unbroken MP4 so playback flows effortlessly!
    const runs: Array<{
      startSec: number;
      endSec: number;
      sourceStartSec: number;
      sourceEndSec: number;
    }> = [];
    for (const seg of project.segments) {
      const prev = runs[runs.length - 1];
      if (
        prev &&
        Math.abs(seg.startSec - prev.endSec) <= 0.05 &&
        Math.abs(seg.sourceStartSec - prev.sourceEndSec) <= 0.05
      ) {
        prev.endSec = seg.endSec;
        prev.sourceEndSec = seg.sourceEndSec;
      } else {
        runs.push({
          startSec: seg.startSec,
          endSec: seg.endSec,
          sourceStartSec: seg.sourceStartSec,
          sourceEndSec: seg.sourceEndSec,
        });
      }
    }

    if (runs.length > 1) {
      const smoothFilename = `clip-${projectId.slice(0, 8)}-smooth.mp4`;
      const smoothPath = path.join(params.uploadsDir, smoothFilename);
      try {
        await stitchCleanRunsToSingleMp4(clipMp4Path, smoothPath, runs);
        const smoothProbe = await probeVideo(smoothPath);
        project.videoUrl = `/media/${encodeURIComponent(smoothFilename)}`;
        project.sourceVideoPath = smoothPath;
        project.sourceDurationSec = smoothProbe.durationSec;
        project.durationSec = +Math.min(project.durationSec, smoothProbe.durationSec).toFixed(3);
        project.segments = project.segments.map((seg, sIdx) => {
          const isLast = sIdx === project.segments.length - 1;
          const clampedEnd = isLast
            ? +Math.min(seg.endSec, smoothProbe.durationSec).toFixed(3)
            : seg.endSec;
          return {
            ...seg,
            endSec: clampedEnd,
            sourceStartSec: seg.startSec,
            sourceEndSec: clampedEnd,
          };
        });
        fs.unlink(clipMp4Path, () => {});
      } catch (stitchErr) {
        console.warn('Smooth stitch fallback to Remotion cuts:', stitchErr);
      }
    }

    return project;
  } finally {
    fs.unlink(audioWavPath, () => {});
  }
}
