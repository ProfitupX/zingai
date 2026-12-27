import cors from 'cors';
import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import multer from 'multer';
import os from 'os';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { ClipLengthPreset, FramingMode } from '../src/types/clipFactory';
import { MAJOR_LANGUAGE_PRESETS } from '../src/types/languages';
import { PromoProject } from '../src/types/promo';
import { CaptionMode, DEFAULT_STYLE_DNA, ReelProject, StyleDNA } from '../src/types/timeline';
import { applyAiEditToProject } from './aiClipEditor';
import {
  analyzeBigVideoForReels,
  produceClipToReelProject,
  scanLocalVideoFolder,
} from './bigVideoClipper';
import {
  generateCaptionEditWithGemini,
  generateRuntimeMotionScenes,
} from './geminiDirector';
import { getGeminiModelChain, PRIMARY_GEMINI_MODEL } from './geminiConfig';
import { resolveOpenSourceSfxAsset } from './openSourceMedia';
import {
  formatTypedMediaQuery,
  PixabayImageType,
  resolvePixabayVideoAsset,
} from './pixabayMedia';
import {
  generateCaptionsTimelineFromAudio,
  generateRuntimeMotionScenesCore,
  SilenceGap,
  SpeechWindow,
} from './serverlessDirector';
import {
  deleteClipSession,
  deleteSavedProject,
  deleteSavedStyle,
  getClipSession,
  getSavedProject,
  listClipSessions,
  listSavedProjects,
  listSavedStyles,
  saveClipSession,
  saveExtractedStyle,
  saveProjectLocal,
} from './localStore';
import { detectSilences, extractAudioWav, probeVideo } from './mediaProcessor';
import { resolveOpenSourceBgmTrack } from './openSourceBgm';
import { extractCleanBgmAudio } from './realMediaFetcher';
import {
  RenderJobStatus,
  renderLogoMotionToMp4,
  renderPromoToMp4,
  renderReelToMp4,
} from './remotionRenderer';
import { extractStyleFromReferenceVideo } from './styleExtractor';
import { extractStyleFromKeyframesBase64 } from './serverlessStyleExtractor';
import {
  adminAdjustUserWallet,
  adminApprovePaymentProof,
  adminRejectPaymentProof,
  adminSetUserBlocked,
  getAdminConnectionStatus,
  getAdminDashboardOverview,
  verifyUserVideoUnlockToken,
} from './supabaseAdmin';

const app = express();
const PORT = Number(process.env.PORT || 3001);
const IS_LOCAL_SERVER = process.env.CAPTIONGLOW_MODE === 'local';

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const RENDERS_DIR = path.resolve(process.cwd(), 'renders');
const PAYMENT_PROOFS_DIR = path.join(UPLOADS_DIR, 'payment_proofs');
const RECEIPTS_DB_FILE = path.join(PAYMENT_PROOFS_DIR, 'receipts.json');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(RENDERS_DIR, { recursive: true });
fs.mkdirSync(PAYMENT_PROOFS_DIR, { recursive: true });

interface PaymentReceiptRecord {
  receiptId: string;
  purpose: 'single_video_unlock' | 'wallet_topup' | 'wallet_debit';
  amountInr: number;
  projectId?: string;
  utrRef?: string;
  screenshotName?: string;
  createdAt: string;
}

function readReceiptMap(): Record<string, PaymentReceiptRecord> {
  try {
    if (fs.existsSync(RECEIPTS_DB_FILE)) {
      return JSON.parse(fs.readFileSync(RECEIPTS_DB_FILE, 'utf8'));
    }
  } catch {
    // ignore corrupt
  }
  return {};
}

function writeReceiptRecord(rec: PaymentReceiptRecord): void {
  const map = readReceiptMap();
  map[rec.receiptId] = rec;
  fs.writeFileSync(RECEIPTS_DB_FILE, JSON.stringify(map, null, 2));
}

app.use(
  cors({
    origin: true,
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);
app.use(express.json({ limit: '15mb' }));

app.use('/media', express.static(UPLOADS_DIR));
app.use('/renders', express.static(RENDERS_DIR));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || '.mp4';
    cb(null, `${Date.now()}-${uuidv4().slice(0, 8)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 250 * 1024 * 1024 },
});

const renderJobs = new Map<string, RenderJobStatus>();

function parseStyleInput(rawStyleJson?: string): StyleDNA {
  if (rawStyleJson) {
    try {
      const parsed = JSON.parse(rawStyleJson);
      if (parsed && typeof parsed === 'object' && parsed.presetName) {
        return { ...DEFAULT_STYLE_DNA, ...parsed };
      }
    } catch {
      // Fallback below
    }
  }
  return { ...DEFAULT_STYLE_DNA };
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    mode: IS_LOCAL_SERVER ? 'local' : 'saas',
    model: PRIMARY_GEMINI_MODEL,
    fallbackModels: getGeminiModelChain(),
  });
});

app.get('/api/languages', (_req, res) => {
  res.json({ languages: MAJOR_LANGUAGE_PRESETS });
});

app.get('/api/styles', (_req, res) => {
  res.json({ styles: listSavedStyles() });
});

app.delete('/api/styles/:id', (req, res) => {
  deleteSavedStyle(req.params.id);
  res.json({ ok: true });
});

app.get('/api/projects', (_req, res) => {
  res.json({ projects: listSavedProjects() });
});

app.get('/api/projects/:id', (req, res) => {
  const project = getSavedProject(req.params.id);
  if (!project) {
    res.status(404).json({ error: 'Project not found' });
    return;
  }
  res.json({ project });
});

app.post('/api/projects', (req, res) => {
  const { project } = req.body as { project?: ReelProject };
  if (!project || !project.id) {
    res.status(400).json({ error: 'Invalid project payload' });
    return;
  }
  const summary = saveProjectLocal(project);
  res.json({ summary });
});

app.delete('/api/projects/:id', (req, res) => {
  deleteSavedProject(req.params.id);
  res.json({ ok: true });
});

/**
 * Extract Reference Video StyleDNA (caption placement, words/beat, highlight code & audio mood)
 */
app.post('/api/style/extract', upload.single('referenceVideo'), async (req, res) => {
  const refPath = req.file?.path;
  try {
    if (Array.isArray(req.body?.framesBase64) && req.body.framesBase64.length > 0) {
      const style = await extractStyleFromKeyframesBase64(req.body.framesBase64);
      res.json({ style });
      return;
    }
    if (!refPath) {
      res.status(400).json({ error: 'No reference video uploaded' });
      return;
    }
    const style = await extractStyleFromReferenceVideo(refPath, UPLOADS_DIR);
    // Also extract normalized stereo MP3 from reference video so users can clone its BGM track with 1 click
    const refAudioName = `ref_bgm_${uuidv4().slice(0, 8)}.mp3`;
    const refAudioPath = path.join(UPLOADS_DIR, 'audio', refAudioName);
    const hasRefAudio = await extractCleanBgmAudio(refPath, refAudioPath, 95);
    if (hasRefAudio) {
      style.referenceBgmUrl = `/media/audio/${encodeURIComponent(refAudioName)}`;
    }
    const saved = saveExtractedStyle(style);
    res.json({ style, saved });
  } catch (err) {
    console.error('Style extract error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to extract reference style',
    });
  } finally {
    if (refPath) {
      fs.unlink(refPath, () => {});
    }
  }
});

app.get('/api/media-proxy', async (req, res) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  const allowedHosts = ['pexels.com', 'cdn.pixabay.com', 'pixabay.com', 'upload.wikimedia.org', 'commons.wikimedia.org', 'archive.org'];
  let allowed = false;
  try {
    const u = new URL(rawUrl);
    allowed = allowedHosts.some((h) => u.hostname.toLowerCase() === h || u.hostname.toLowerCase().endsWith(`.${h}`));
  } catch {
    allowed = false;
  }
  if (!rawUrl || !allowed) {
    res.status(400).json({ error: 'Invalid media proxy URL' });
    return;
  }
  try {
    const reqHeaders: Record<string, string> = { 'User-Agent': 'ZingAIStudio/1.0' };
    if (typeof req.headers.range === 'string') {
      reqHeaders.Range = req.headers.range;
    }
    const upstream = await fetch(rawUrl, { headers: reqHeaders, signal: AbortSignal.timeout(15000), redirect: 'follow' });
    if (!upstream.ok && upstream.status !== 206) {
      res.status(upstream.status).end();
      return;
    }
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Content-Type', upstream.headers.get('content-type') || 'video/mp4');
    const cr = upstream.headers.get('content-range');
    if (cr) res.setHeader('Content-Range', cr);
    const cl = upstream.headers.get('content-length');
    if (cl) res.setHeader('Content-Length', cl);
    res.status(upstream.status).send(Buffer.from(await upstream.arrayBuffer()));
  } catch {
    res.status(502).json({ error: 'Media proxy failed' });
  }
});

/**
 * Open-source royalty-free background music resolver (mirrored for both local & serverless builds)
 */
app.get('/api/bgm', async (req, res) => {
  const mood = typeof req.query.mood === 'string' ? req.query.mood.trim() : 'chill lofi';
  const seed = typeof req.query.seed === 'string' ? req.query.seed.trim() : String(Date.now());
  try {
    const track = await resolveOpenSourceBgmTrack(mood, seed, 4_000_000);
    if (!track) {
      res.status(404).json({ error: 'No open-source BGM track available right now' });
      return;
    }
    res.json({
      ok: true,
      bgmUrl: `/api/media-proxy?url=${encodeURIComponent(track.url)}`,
      directUrl: track.url,
      title: track.title,
      sourceName: track.sourceName,
      license: track.license,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Open-source BGM lookup failed',
    });
  }
});

/**
 * Open-source royalty-free SFX resolver (Internet Archive / Wikimedia Commons CC)
 */
app.get('/api/sfx', async (req, res) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : 'whoosh transition';
  const seed = typeof req.query.seed === 'string' ? req.query.seed.trim() : String(Date.now());
  try {
    const asset = await resolveOpenSourceSfxAsset(query, seed);
    if (!asset) {
      res.status(404).json({ error: 'No open-source SFX available' });
      return;
    }
    res.json({
      ok: true,
      sfxUrl: `/api/media-proxy?url=${encodeURIComponent(asset.url)}`,
      directUrl: asset.url,
      title: asset.title,
      sourceName: asset.sourceName,
      license: asset.license,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Open-source SFX lookup failed',
    });
  }
});

/**
 * Pixabay + Open-source B-roll video resolver
 */
app.get('/api/broll-video', async (req, res) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : 'tech kinetic motion';
  const seed = typeof req.query.seed === 'string' ? req.query.seed.trim() : String(Date.now());
  try {
    const asset = await resolvePixabayVideoAsset(query, seed, 3_900_000);
    if (!asset) {
      res.status(404).json({ error: 'No Pixabay / open-source B-roll video available' });
      return;
    }
    res.json({
      ok: true,
      videoUrl: `/api/media-proxy?url=${encodeURIComponent(asset.url)}`,
      directUrl: asset.url,
      title: asset.tags,
      sourceName: asset.sourceName,
      license: asset.license,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Pixabay B-roll video lookup failed',
    });
  }
});

/**
 * Upload ANY song, film audio clip, or video track from user's device and convert to normalized BGM MP3
 */
app.post('/api/bgm/upload', upload.single('audioFile'), async (req, res) => {
  const srcPath = req.file?.path;
  try {
    if (!srcPath) {
      res.status(400).json({ error: 'No song or audio file uploaded' });
      return;
    }
    const bgmName = `custom_bgm_${Date.now()}-${uuidv4().slice(0, 6)}.mp3`;
    const outPath = path.join(UPLOADS_DIR, 'audio', bgmName);
    const ok = await extractCleanBgmAudio(srcPath, outPath, 120);
    if (!ok) {
      res.status(400).json({ error: 'Could not extract audio stream from uploaded file' });
      return;
    }
    res.json({ bgmUrl: `/media/audio/${encodeURIComponent(bgmName)}` });
  } catch (err) {
    console.error('Custom BGM upload error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to process BGM audio',
    });
  } finally {
    if (srcPath) {
      fs.unlink(srcPath, () => {});
    }
  }
});

/**
 * Upload custom Sound Effect / Film SFX clip (trimmed cleanly under 2.5s normalized MP3)
 */
app.post('/api/sfx/upload', upload.single('audioFile'), async (req, res) => {
  const srcPath = req.file?.path;
  try {
    if (!srcPath) {
      res.status(400).json({ error: 'No SFX audio file uploaded' });
      return;
    }
    const sfxName = `custom_sfx_${Date.now()}-${uuidv4().slice(0, 6)}.mp3`;
    const outPath = path.join(UPLOADS_DIR, 'audio', sfxName);
    const ok = await extractCleanBgmAudio(srcPath, outPath, 2.5);
    if (!ok) {
      res.status(400).json({ error: 'Could not extract audio stream from SFX file' });
      return;
    }
    res.json({ sfxUrl: `/media/audio/${encodeURIComponent(sfxName)}` });
  } catch (err) {
    console.error('Custom SFX upload error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to process SFX audio',
    });
  } finally {
    if (srcPath) {
      fs.unlink(srcPath, () => {});
    }
  }
});

/**
 * Regenerate bespoke AI animated vector illustration & motion graphics for a single timeline beat
 */
app.post('/api/motion/regenerate', async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY || '';
    const { segment, brief, imageQuery, imageType, videoQuery, style } = req.body as {
      segment?: ReelProject['segments'][number];
      brief?: string;
      imageQuery?: string;
      imageType?: PixabayImageType;
      videoQuery?: string;
      style?: StyleDNA;
    };
    if (!segment) {
      res.status(400).json({ error: 'Segment payload is required' });
      return;
    }

    const nextImageQuery =
      typeof imageQuery === 'string' ? imageQuery.trim() : segment.runtimeMotion?.mediaQuery;
    const nextImageType: PixabayImageType = imageType || 'all';
    const nextVideoQuery = typeof videoQuery === 'string' ? videoQuery.trim() : undefined;
    const segClone: ReelProject['segments'][number] = {
      ...segment,
      type: 'motion_highlight',
      runtimeMotion: {
        mode: segment.runtimeMotion?.mode || 'split_pip',
        label: brief?.trim() || segment.runtimeMotion?.label || 'Motion Highlight',
        bgColor: segment.runtimeMotion?.bgColor || style?.cardBgColor || '#17143A',
        headline: brief?.trim() || segment.runtimeMotion?.headline || segment.runtimeMotion?.label,
        subline: segment.runtimeMotion?.subline,
        metricValue: segment.runtimeMotion?.metricValue,
        badgeText: segment.runtimeMotion?.badgeText,
        mediaQuery: nextImageQuery || nextVideoQuery || segment.runtimeMotion?.mediaQuery,
        mediaType: nextVideoQuery
          ? 'video'
          : typeof imageQuery === 'string' && imageQuery.trim()
            ? nextImageType
            : segment.runtimeMotion?.mediaType,
        imageUrl: typeof imageQuery === 'string' ? undefined : segment.runtimeMotion?.imageUrl,
        videoBrollUrl:
          typeof videoQuery === 'string' || (typeof imageQuery === 'string' && imageQuery.trim())
            ? undefined
            : segment.runtimeMotion?.videoBrollUrl,
        secondaryImageUrl: undefined,
        aiScene: undefined,
        html: '',
        css: '',
      },
    };
    const fallbackBrief =
      brief?.trim() ||
      segment.runtimeMotion?.label ||
      segment.words.map((w) => w.text).join(' ') ||
      'Key storytelling highlight';
    const briefs = new Map<string, string>([[segClone.id, fallbackBrief]]);
    const imgQueries = new Map<string, string>();
    if (typeof imageQuery === 'string' && imageQuery.trim()) {
      imgQueries.set(segClone.id, formatTypedMediaQuery(imageQuery.trim(), nextImageType));
    }
    const vidQueries = new Map<string, string>();
    if (nextVideoQuery) {
      vidQueries.set(segClone.id, nextVideoQuery);
    }

    await generateRuntimeMotionScenes(
      apiKey,
      [segClone],
      briefs,
      style || DEFAULT_STYLE_DNA,
      imgQueries,
      vidQueries
    );

    res.json({ runtimeMotion: segClone.runtimeMotion });
  } catch (err) {
    console.error('Motion regeneration error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to regenerate motion illustration',
    });
  }
});

/**
 * Vercel-compatible split endpoint: Stage 1 audio -> timeline + BGM/SFX specs (local dev mirror)
 */
app.post('/api/captions', async (req, res) => {
  try {
    const body = (req.body || {}) as {
      projectId?: string;
      title?: string;
      audioBase64?: string;
      mimeType?: string;
      durationSec?: number;
      speechWindows?: SpeechWindow[];
      silences?: SilenceGap[];
      languageId?: string;
      customLanguageName?: string;
      captionMode?: CaptionMode;
      editingStyleId?: string;
      style?: StyleDNA;
      removeSilences?: boolean;
    };

    if (!body.audioBase64 || !Number.isFinite(Number(body.durationSec))) {
      res.status(400).json({ error: 'audioBase64 and durationSec are required' });
      return;
    }

    const durationSec = Math.max(0.5, Number(body.durationSec));
    if (durationSec > 61.5) {
      res.status(400).json({
        error: `Raw video duration (${durationSec.toFixed(1)}s) exceeds the 60-second SaaS limit.`,
      });
      return;
    }

    const result = await generateCaptionsTimelineFromAudio({
      projectId: body.projectId,
      title: body.title || 'ZingAI Reel',
      audioBase64: body.audioBase64,
      mimeType: body.mimeType || 'audio/wav',
      durationSec,
      speechWindows: Array.isArray(body.speechWindows) ? body.speechWindows : [],
      silences: Array.isArray(body.silences) ? body.silences : [],
      languageId: body.languageId || 'tanglish',
      customLanguageName: body.customLanguageName,
      captionMode:
        body.captionMode === 'adapt_to_language' ? 'adapt_to_language' : 'spoken_romanized',
      editingStyleId: body.editingStyleId || 'auto_ai_best',
      style: { ...DEFAULT_STYLE_DNA, ...(body.style || {}) },
      removeSilences: body.removeSilences !== false,
    });

    res.json(result);
  } catch (err) {
    console.error('Captions API error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to transcribe and cut Reel',
    });
  }
});

/**
 * Vercel-compatible split endpoint: Stage 2 motion graphics + inline exact photos (local dev mirror)
 */
app.post('/api/motion', async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY || '';
    const body = (req.body || {}) as {
      segments?: ReelProject['segments'];
      briefs?: Record<string, string>;
      imageQueries?: Record<string, string>;
      videoQueries?: Record<string, string>;
      style?: StyleDNA;
    };

    if (!Array.isArray(body.segments)) {
      res.status(400).json({ error: 'segments array is required' });
      return;
    }

    const segmentsCopy = JSON.parse(JSON.stringify(body.segments)) as ReelProject['segments'];
    const briefsMap = new Map<string, string>(Object.entries(body.briefs || {}));
    const queriesMap = new Map<string, string>(Object.entries(body.imageQueries || {}));
    const vidQueriesMap = new Map<string, string>(Object.entries(body.videoQueries || {}));
    const style = { ...DEFAULT_STYLE_DNA, ...(body.style || {}) };

    await generateRuntimeMotionScenesCore(
      apiKey,
      segmentsCopy,
      briefsMap,
      style,
      queriesMap,
      vidQueriesMap
    );

    const scenesById: Record<string, ReelProject['segments'][number]['runtimeMotion']> = {};
    for (const seg of segmentsCopy) {
      if (seg.type === 'motion_highlight' && seg.runtimeMotion) {
        scenesById[seg.id] = seg.runtimeMotion;
      }
    }

    res.json({ scenesById });
  } catch (err) {
    console.error('Motion API error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to generate motion scenes',
    });
  }
});

/**
 * Vercel-compatible export unlock verification endpoint (local dev mirror)
 */
app.post('/api/render-verify', async (req, res) => {
  try {
    const authHeader =
      typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
    const { projectId, unlockToken, durationSec } = (req.body || {}) as {
      projectId?: string;
      unlockToken?: string;
      durationSec?: number;
    };

    if (!projectId) {
      res.status(400).json({ error: 'projectId is required' });
      return;
    }

    const result = await verifyUserVideoUnlockToken({
      jwt: authHeader,
      projectId,
      unlockToken,
      durationSec: Number(durationSec || 0),
    });

    if (!result.ok) {
      res.status(402).json({ error: result.error });
      return;
    }

    res.json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to verify payment unlock',
    });
  }
});

/**
 * Upload raw video + generate reference-matched captions, runtime motion code & custom audio
 */
app.post('/api/analyze', upload.single('video'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No video file uploaded' });
      return;
    }

    const captionMode: CaptionMode =
      req.body.captionMode === 'adapt_to_language'
        ? 'adapt_to_language'
        : 'spoken_romanized';
    const languageId =
      typeof req.body.languageId === 'string' && req.body.languageId.trim()
        ? req.body.languageId.trim()
        : 'tanglish';
    const customLanguageName =
      typeof req.body.customLanguageName === 'string'
        ? req.body.customLanguageName.trim()
        : undefined;
    const style = parseStyleInput(req.body.styleJson);
    const editingStyleId =
      typeof req.body.editingStyleId === 'string' && req.body.editingStyleId.trim()
        ? req.body.editingStyleId.trim()
        : 'auto_ai_best';
    const removeSilences = req.body.removeSilences !== 'false';

    const videoPath = req.file.path;
    const filename = path.basename(videoPath);
    const videoUrl = `/media/${encodeURIComponent(filename)}`;
    const projectId = uuidv4();
    const audioWavPath = path.join(UPLOADS_DIR, `${projectId}.wav`);

    const probe = await probeVideo(videoPath);

    // Strict 60-second raw upload limit in SaaS production mode (pricing scales on uploaded raw length)
    if (!IS_LOCAL_SERVER && probe.durationSec > 60.5) {
      fs.unlink(videoPath, () => {});
      res.status(400).json({
        error: `Raw video duration (${probe.durationSec.toFixed(
          1
        )}s) exceeds the 60-second limit. Please upload a clip under 60 seconds.`,
      });
      return;
    }

    const silences = await detectSilences(videoPath);
    await extractAudioWav(videoPath, audioWavPath);

    const project = await generateCaptionEditWithGemini({
      projectId,
      title: path.parse(req.file.originalname).name,
      videoUrl,
      sourceVideoPath: videoPath,
      audioWavPath,
      durationSec: probe.durationSec,
      languageId,
      customLanguageName,
      captionMode,
      style,
      editingStyleId,
      removeSilences,
      silences,
    });

    fs.unlink(audioWavPath, () => {});
    saveProjectLocal(project);
    res.json({ project, probe });
  } catch (err) {
    console.error('Analyze error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to analyze video',
    });
  }
});

app.post('/api/reanalyze', async (req, res) => {
  try {
    const {
      sourceVideoPath,
      videoUrl,
      title,
      languageId,
      customLanguageName,
      captionMode,
      style,
      editingStyleId,
      removeSilences,
    } = req.body as {
      sourceVideoPath: string;
      videoUrl: string;
      title?: string;
      languageId?: string;
      customLanguageName?: string;
      captionMode?: CaptionMode;
      style?: StyleDNA;
      editingStyleId?: string;
      removeSilences?: boolean;
    };

    if (!sourceVideoPath || !fs.existsSync(sourceVideoPath)) {
      res.status(400).json({ error: 'Source video not found on server' });
      return;
    }

    const projectId = uuidv4();
    const audioWavPath = path.join(UPLOADS_DIR, `${projectId}.wav`);
    const [probe, silences] = await Promise.all([
      probeVideo(sourceVideoPath),
      detectSilences(sourceVideoPath),
    ]);
    await extractAudioWav(sourceVideoPath, audioWavPath);

    const resolvedStyle =
      style && style.presetName ? { ...DEFAULT_STYLE_DNA, ...style } : { ...DEFAULT_STYLE_DNA };

    const project = await generateCaptionEditWithGemini({
      projectId,
      title: title || 'Editorial Caption Reel',
      videoUrl,
      sourceVideoPath,
      audioWavPath,
      durationSec: probe.durationSec,
      languageId: languageId || 'tanglish',
      customLanguageName,
      captionMode:
        captionMode === 'adapt_to_language' ? 'adapt_to_language' : 'spoken_romanized',
      style: resolvedStyle,
      editingStyleId,
      removeSilences: removeSilences !== false,
      silences,
    });

    fs.unlink(audioWavPath, () => {});
    saveProjectLocal(project);
    res.json({ project, probe });
  } catch (err) {
    console.error('Reanalyze error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to re-analyze video',
    });
  }
});

/**
 * Validate uploaded UPI payment screenshot proof (`8098824262@paytm`).
 * Stored in Supabase `cg_payment_proofs` with `status = 'pending'` until Owner Local Admin approves.
 */
app.post('/api/payments/submit-proof', upload.single('screenshot'), (req, res) => {
  const srcPath = req.file?.path;
  try {
    if (!req.file || !srcPath) {
      res.status(400).json({ error: 'Payment screenshot image is required as proof' });
      return;
    }

    const mime = (req.file.mimetype || '').toLowerCase();
    const fileSize = fs.statSync(srcPath).size;
    if (!mime.startsWith('image/') || fileSize < 2000) {
      fs.unlink(srcPath, () => {});
      res.status(400).json({
        error: 'Please upload a valid UPI payment screenshot image (PNG/JPG/WebP)',
      });
      return;
    }

    const amountInr = Number(req.body.amountInr || 0);
    if (!Number.isFinite(amountInr) || amountInr < 29) {
      fs.unlink(srcPath, () => {});
      res.status(400).json({ error: 'Invalid payment amount (minimum ₹29)' });
      return;
    }

    const purpose =
      req.body.purpose === 'wallet_topup' ? 'wallet_topup' : 'single_video_unlock';
    const projectId =
      typeof req.body.projectId === 'string' && req.body.projectId.trim()
        ? req.body.projectId.trim()
        : undefined;
    const utrRef = typeof req.body.utrRef === 'string' ? req.body.utrRef.trim() : '';

    const ext = path.extname(req.file.originalname) || '.png';
    const archivedName = `upi_${Date.now()}_${uuidv4().slice(0, 6)}${ext}`;
    const archivedPath = path.join(PAYMENT_PROOFS_DIR, archivedName);
    fs.renameSync(srcPath, archivedPath);

    const receiptId = `pending_${uuidv4().replace(/-/g, '').slice(0, 14)}`;
    writeReceiptRecord({
      receiptId,
      purpose,
      amountInr: Math.round(amountInr),
      projectId,
      utrRef,
      screenshotName: archivedName,
      createdAt: new Date().toISOString(),
    });

    res.json({
      ok: true,
      status: 'pending',
      screenshotName: archivedName,
      amountInr: Math.round(amountInr),
      purpose,
    });
  } catch (err) {
    if (srcPath) fs.unlink(srcPath, () => {});
    console.error('Payment proof error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to store payment screenshot',
    });
  }
});

app.post('/api/render', async (req, res) => {
  const { project, exportToFolder, exportFileName } = req.body as {
    project?: ReelProject;
    exportToFolder?: string;
    exportFileName?: string;
  };
  if (!project || !Array.isArray(project.segments)) {
    res.status(400).json({ error: 'Invalid project payload' });
    return;
  }

  // Strict SaaS Download Lock: MP4 render requires verified Supabase unlock receipt (wallet or manual admin approval)
  if (!IS_LOCAL_SERVER) {
    try {
      let effectiveDurationSec = Number(project.sourceDurationSec || project.durationSec || 0);
      if (project.sourceVideoPath && fs.existsSync(project.sourceVideoPath)) {
        try {
          const probed = await probeVideo(project.sourceVideoPath);
          effectiveDurationSec = Math.max(effectiveDurationSec, probed.durationSec);
        } catch {
          // keep client reported duration if file unavailable
        }
      }

      const authHeader =
        typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
      const verification = await verifyUserVideoUnlockToken({
        jwt: authHeader,
        projectId: project.id,
        unlockToken: project.paidUnlockToken,
        durationSec: effectiveDurationSec,
      });

      if (!verification.ok) {
        res.status(402).json({
          error:
            verification.error ||
            'Download locked: Complete UPI payment verification or unlock via Wallet before exporting MP4.',
        });
        return;
      }
    } catch (verifyErr) {
      res.status(500).json({
        error:
          verifyErr instanceof Error
            ? verifyErr.message
            : 'Failed to verify payment unlock status',
      });
      return;
    }
  }

  const jobId = uuidv4();
  const outputFilename = `reel-${jobId.slice(0, 8)}.mp4`;
  const outputPath = path.join(RENDERS_DIR, outputFilename);

  const initialJob: RenderJobStatus = {
    id: jobId,
    status: 'queued',
    progress: 0,
    outputUrl: `/renders/${outputFilename}`,
  };
  renderJobs.set(jobId, initialJob);

  renderReelToMp4(project, outputPath, PORT, (patch) => {
    const prev = renderJobs.get(jobId);
    if (!prev) return;
    const nextPatch = { ...patch };

    if (IS_LOCAL_SERVER && patch.status === 'done' && exportToFolder && fs.existsSync(exportToFolder)) {
      try {
        const outDir = path.join(exportToFolder, 'reels_output');
        fs.mkdirSync(outDir, { recursive: true });
        const safeName = (exportFileName || project.title || outputFilename)
          .replace(/[<>:"/\\|?*]+/g, '-')
          .replace(/\s+/g, '_')
          .slice(0, 64);
        const destPath = path.join(
          outDir,
          safeName.toLowerCase().endsWith('.mp4') ? safeName : `${safeName}.mp4`
        );
        fs.copyFileSync(outputPath, destPath);
        nextPatch.exportedFilePath = destPath;
      } catch (copyErr) {
        console.warn('Could not copy exported MP4 to folder:', copyErr);
      }
    }

    renderJobs.set(jobId, { ...prev, ...nextPatch });
  });

  res.json({ jobId });
});

// ======================== BIG VIDEO -> REELS CLIP FACTORY ROUTES ========================

app.use('/api/factory', (_req, res, next) => {
  if (!IS_LOCAL_SERVER) {
    res.status(403).json({ error: 'Big Video Clip Factory is reserved for Owner Local Mode.' });
    return;
  }
  next();
});

app.post('/api/factory/scan', async (req, res) => {
  try {
    const { folderPath } = req.body as { folderPath?: string };
    if (!folderPath || !folderPath.trim()) {
      res.status(400).json({ error: 'Please enter a valid local folder path' });
      return;
    }
    const result = await scanLocalVideoFolder(folderPath);
    res.json(result);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to scan local folder',
    });
  }
});

app.get('/api/factory/sessions', (_req, res) => {
  res.json({ sessions: listClipSessions() });
});

app.get('/api/factory/sessions/:id', (req, res) => {
  const session = getClipSession(req.params.id);
  if (!session) {
    res.status(404).json({ error: 'Clip session not found' });
    return;
  }
  res.json({ session });
});

app.delete('/api/factory/sessions/:id', (req, res) => {
  deleteClipSession(req.params.id);
  res.json({ ok: true });
});

app.post('/api/factory/analyze', async (req, res) => {
  try {
    const {
      sourceFolder,
      videoPath,
      languageId,
      customLanguageName,
      captionMode,
      framingMode,
      lengthPreset,
      targetClipCount,
    } = req.body as {
      sourceFolder?: string;
      videoPath?: string;
      languageId?: string;
      customLanguageName?: string;
      captionMode?: CaptionMode;
      framingMode?: FramingMode;
      lengthPreset?: ClipLengthPreset;
      targetClipCount?: number;
    };

    if (!videoPath || !fs.existsSync(videoPath)) {
      res.status(400).json({ error: 'Source video file not found' });
      return;
    }

    const session = await analyzeBigVideoForReels({
      sourceFolder: sourceFolder || path.dirname(videoPath),
      videoPath,
      languageId: languageId || 'tanglish',
      customLanguageName,
      captionMode:
        captionMode === 'adapt_to_language' ? 'adapt_to_language' : 'spoken_romanized',
      framingMode: framingMode === 'landscape_blurred' ? 'landscape_blurred' : 'portrait_crop',
      lengthPreset:
        lengthPreset === 'short_15_30' || lengthPreset === 'story_30_55'
          ? lengthPreset
          : 'auto',
      targetClipCount,
      tempDir: UPLOADS_DIR,
    });

    const saved = saveClipSession(session);
    res.json({ session: saved });
  } catch (err) {
    console.error('Factory analyze error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to analyze big video for clips',
    });
  }
});

app.post('/api/factory/produce-clip', async (req, res) => {
  try {
    const {
      sessionId,
      clipId,
      framingMode,
      languageId,
      customLanguageName,
      captionMode,
      templateIdOverride,
      baseStyle,
      removeSilences,
      fastPace,
    } = req.body as {
      sessionId?: string;
      clipId?: string;
      framingMode?: FramingMode;
      languageId?: string;
      customLanguageName?: string;
      captionMode?: CaptionMode;
      templateIdOverride?: string;
      baseStyle?: StyleDNA;
      removeSilences?: boolean;
      fastPace?: boolean;
    };

    if (!sessionId || !clipId) {
      res.status(400).json({ error: 'sessionId and clipId are required' });
      return;
    }

    const session = getClipSession(sessionId);
    if (!session) {
      res.status(404).json({ error: 'Clip session not found' });
      return;
    }

    const clip = session.clips.find((c) => c.id === clipId);
    if (!clip) {
      res.status(404).json({ error: 'Clip candidate not found' });
      return;
    }

    const workingSession = {
      ...session,
      framingMode: framingMode || session.framingMode,
      languageId: languageId || session.languageId,
      customLanguageName: customLanguageName ?? session.customLanguageName,
      captionMode: captionMode || session.captionMode,
    };

    const project = await produceClipToReelProject({
      session: workingSession,
      clip,
      uploadsDir: UPLOADS_DIR,
      baseStyle,
      templateIdOverride,
      removeSilences,
      fastPace,
    });

    saveProjectLocal(project);

    const updatedSession = saveClipSession({
      ...workingSession,
      clips: workingSession.clips.map((c) =>
        c.id === clipId
          ? {
              ...c,
              status: 'ready',
              error: undefined,
              outputUrl: undefined,
              exportedFilePath: undefined,
              suggestedTemplateId: templateIdOverride || c.suggestedTemplateId,
              project,
            }
          : c
      ),
    });

    const updatedClip = updatedSession.clips.find((c) => c.id === clipId);
    res.json({ session: updatedSession, clip: updatedClip, project });
  } catch (err) {
    console.error('Produce clip error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to produce Reel clip',
    });
  }
});

app.post('/api/factory/update-clip-project', (req, res) => {
  const { sessionId, clipId, project, outputUrl, exportedFilePath, status } = req.body as {
    sessionId?: string;
    clipId?: string;
    project?: ReelProject;
    outputUrl?: string;
    exportedFilePath?: string;
    status?: 'ready' | 'exported';
  };
  if (!sessionId || !clipId) {
    res.status(400).json({ error: 'sessionId and clipId required' });
    return;
  }
  const session = getClipSession(sessionId);
  if (!session) {
    res.status(404).json({ error: 'Clip session not found' });
    return;
  }
  if (project) saveProjectLocal(project);
  const updated = saveClipSession({
    ...session,
    clips: session.clips.map((c) =>
      c.id === clipId
        ? {
            ...c,
            ...(project ? { project } : {}),
            ...(outputUrl ? { outputUrl } : {}),
            ...(exportedFilePath ? { exportedFilePath } : {}),
            ...(status ? { status } : {}),
          }
        : c
    ),
  });
  res.json({ session: updated });
});

app.post('/api/ai-edit-clip', async (req, res) => {
  if (!IS_LOCAL_SERVER) {
    res.status(403).json({ error: 'Live AI Edit is reserved for Owner Local Studio only.' });
    return;
  }
  try {
    const { project, instruction, sessionId, clipId } = req.body as {
      project?: ReelProject;
      instruction?: string;
      sessionId?: string;
      clipId?: string;
    };

    if (!project || !instruction?.trim()) {
      res.status(400).json({ error: 'project and instruction are required' });
      return;
    }

    const result = await applyAiEditToProject(project, instruction.trim());
    saveProjectLocal(result.project);

    if (sessionId && clipId) {
      const session = getClipSession(sessionId);
      if (session) {
        saveClipSession({
          ...session,
          clips: session.clips.map((c) =>
            c.id === clipId ? { ...c, project: result.project } : c
          ),
        });
      }
    }

    res.json(result);
  } catch (err) {
    console.error('AI edit clip error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to apply AI edit',
    });
  }
});

app.get('/api/render/:jobId', (req, res) => {
  const job = renderJobs.get(req.params.jobId);
  if (!job) {
    res.status(404).json({ error: 'Render job not found' });
    return;
  }
  res.json(job);
});

// ======================== OWNER LOCAL: ZINGAI 9:16 MARKETING REEL MAKER ========================

app.post('/api/promo/upload-clip', upload.single('video'), async (req, res) => {
  try {
    if (!IS_LOCAL_SERVER) {
      if (req.file?.path) fs.unlink(req.file.path, () => {});
      res.status(403).json({ error: 'Marketing Promo Maker is reserved for Owner Local Mode.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'No video file uploaded' });
      return;
    }
    const probe = await probeVideo(req.file.path);
    const filename = path.basename(req.file.path);
    res.json({
      url: `/media/${encodeURIComponent(filename)}`,
      sourcePath: req.file.path,
      durationSec: probe.durationSec,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to upload marketing clip',
    });
  }
});

app.post('/api/promo/render', (req, res) => {
  if (!IS_LOCAL_SERVER) {
    res.status(403).json({ error: 'Marketing Promo render is reserved for Owner Local Mode.' });
    return;
  }
  const { promo } = req.body as { promo?: PromoProject };
  if (!promo) {
    res.status(400).json({ error: 'Promo payload is required' });
    return;
  }

  const jobId = uuidv4();
  const outputFilename = `zingai-promo-${jobId.slice(0, 8)}.mp4`;
  const outputPath = path.join(RENDERS_DIR, outputFilename);

  const initialJob: RenderJobStatus = {
    id: jobId,
    status: 'queued',
    progress: 0,
    outputUrl: `/renders/${outputFilename}`,
  };
  renderJobs.set(jobId, initialJob);

  renderPromoToMp4(promo, outputPath, PORT, (patch) => {
    const prev = renderJobs.get(jobId);
    if (!prev) return;
    renderJobs.set(jobId, { ...prev, ...patch });
  });

  res.json({ jobId, outputUrl: `/renders/${outputFilename}` });
});

app.post('/api/promo/render-logo', (req, res) => {
  if (!IS_LOCAL_SERVER) {
    res.status(403).json({ error: 'Logo Motion Studio is reserved for Owner Local Mode.' });
    return;
  }
  const { variant, subtitle } = req.body as {
    variant?: 'dark' | 'electric';
    subtitle?: string;
  };
  const safeVariant = variant === 'electric' ? 'electric' : 'dark';
  const safeSubtitle = (subtitle || 'AI REELS STUDIO').trim().slice(0, 32);

  const jobId = uuidv4();
  const outputFilename = `zingai-logo-${safeVariant}-${jobId.slice(0, 8)}.mp4`;
  const outputPath = path.join(RENDERS_DIR, outputFilename);

  const initialJob: RenderJobStatus = {
    id: jobId,
    status: 'queued',
    progress: 0,
    outputUrl: `/renders/${outputFilename}`,
  };
  renderJobs.set(jobId, initialJob);

  renderLogoMotionToMp4(safeVariant, safeSubtitle, outputPath, (patch) => {
    const prev = renderJobs.get(jobId);
    if (!prev) return;
    renderJobs.set(jobId, { ...prev, ...patch });
  });

  res.json({ jobId, outputUrl: `/renders/${outputFilename}` });
});

// ======================== OWNER LOCAL: ADMIN PAYMENTS, WALLETS & USERS API ========================

app.use('/api/admin', (_req, res, next) => {
  if (!IS_LOCAL_SERVER) {
    res.status(403).json({ error: 'Owner Admin Panel is restricted to Owner Local Mode only.' });
    return;
  }
  next();
});

app.get('/api/admin/status', async (_req, res) => {
  const status = await getAdminConnectionStatus();
  res.json(status);
});

app.get('/api/admin/overview', async (_req, res) => {
  try {
    const overview = await getAdminDashboardOverview();
    res.json(overview);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to load admin overview',
    });
  }
});

app.post('/api/admin/proofs/:id/approve', async (req, res) => {
  try {
    const { adminNote, approvedCreditInr, reviewedBy } = req.body as {
      adminNote?: string;
      approvedCreditInr?: number;
      reviewedBy?: string;
    };
    const updated = await adminApprovePaymentProof(req.params.id, {
      adminNote,
      approvedCreditInr,
      reviewedBy,
    });
    res.json({ ok: true, proof: updated });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to approve payment proof',
    });
  }
});

app.post('/api/admin/proofs/:id/reject', async (req, res) => {
  try {
    const { adminNote, reviewedBy } = req.body as { adminNote?: string; reviewedBy?: string };
    const updated = await adminRejectPaymentProof(req.params.id, {
      adminNote: adminNote || 'Screenshot unclear / payment not received',
      reviewedBy,
    });
    res.json({ ok: true, proof: updated });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to reject payment proof',
    });
  }
});

app.post('/api/admin/users/:id/wallet', async (req, res) => {
  try {
    const { action, amountInr, note } = req.body as {
      action?: 'credit' | 'debit';
      amountInr?: number;
      note?: string;
    };
    const user = await adminAdjustUserWallet(req.params.id, {
      action: action === 'debit' ? 'debit' : 'credit',
      amountInr: Number(amountInr || 0),
      note: note || '',
    });
    res.json({ ok: true, user });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to adjust wallet balance',
    });
  }
});

app.post('/api/admin/users/:id/block', async (req, res) => {
  try {
    const { isBlocked } = req.body as { isBlocked?: boolean };
    const user = await adminSetUserBlocked(req.params.id, Boolean(isBlocked));
    res.json({ ok: true, user });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to update user block status',
    });
  }
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

process.on('unhandledRejection', (reason) => {
  console.error('[ZingAI API] Unhandled Rejection:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('[ZingAI API] Uncaught Exception:', err);
});

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`🎬 ZingAI Studio API running at http://localhost:${PORT}`);
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      const fam = String(net.family);
      if ((fam === 'IPv4' || fam === '4') && !net.internal) {
        console.log(`📱 LAN API reachable at http://${net.address}:${PORT} (${name})`);
      }
    }
  }
});
server.requestTimeout = 300_000;
server.headersTimeout = 65_000;
