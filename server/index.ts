import cors from 'cors';
import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { CaptionMode, ReelProject } from '../src/types/timeline';
import { generateTanglishEditWithGemini } from './geminiDirector';
import { detectSilences, extractAudioWav, probeVideo } from './mediaProcessor';
import { RenderJobStatus, renderReelToMp4 } from './remotionRenderer';
import { ensureSfxAssets } from './sfxSynth';

const app = express();
const PORT = Number(process.env.PORT || 3001);

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const RENDERS_DIR = path.resolve(process.cwd(), 'renders');
const PUBLIC_DIR = path.resolve(process.cwd(), 'public');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(RENDERS_DIR, { recursive: true });
ensureSfxAssets(PUBLIC_DIR);

app.use(cors());
app.use(express.json({ limit: '15mb' }));

// Static serving for uploaded videos, renders, and public SFX
app.use('/media', express.static(UPLOADS_DIR));
app.use('/renders', express.static(RENDERS_DIR));
app.use('/sfx', express.static(path.join(PUBLIC_DIR, 'sfx')));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || '.mp4';
    cb(null, `${Date.now()}-${uuidv4().slice(0, 8)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 250 * 1024 * 1024 }, // 250MB max
});

const renderJobs = new Map<string, RenderJobStatus>();

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, model: process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite' });
});

/**
 * Upload raw video + run FFmpeg audio extraction + Gemini Tanglish Director
 */
app.post('/api/analyze', upload.single('video'), async (req, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No video file uploaded' });
      return;
    }

    const captionMode: CaptionMode =
      req.body.captionMode === 'english_to_tanglish'
        ? 'english_to_tanglish'
        : 'tanglish_spoken';
    const removeSilences = req.body.removeSilences !== 'false';

    const videoPath = req.file.path;
    const filename = path.basename(videoPath);
    const videoUrl = `/media/${encodeURIComponent(filename)}`;
    const projectId = uuidv4();
    const audioWavPath = path.join(UPLOADS_DIR, `${projectId}.wav`);

    const [probe, silences] = await Promise.all([
      probeVideo(videoPath),
      detectSilences(videoPath),
    ]);

    await extractAudioWav(videoPath, audioWavPath);

    const project = await generateTanglishEditWithGemini({
      projectId,
      title: path.parse(req.file.originalname).name,
      videoUrl,
      sourceVideoPath: videoPath,
      audioWavPath,
      durationSec: probe.durationSec,
      captionMode,
      removeSilences,
      silences,
    });

    // Cleanup temporary extracted wav
    fs.unlink(audioWavPath, () => {});

    res.json({ project, probe });
  } catch (err) {
    console.error('Analyze error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to analyze video',
    });
  }
});

/**
 * Re-generate AI edit on an already uploaded video (switch mode or regenerate)
 */
app.post('/api/reanalyze', async (req, res) => {
  try {
    const { sourceVideoPath, videoUrl, title, captionMode, removeSilences } = req.body as {
      sourceVideoPath: string;
      videoUrl: string;
      title?: string;
      captionMode?: CaptionMode;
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

    const project = await generateTanglishEditWithGemini({
      projectId,
      title: title || 'Tanglish Editorial Reel',
      videoUrl,
      sourceVideoPath,
      audioWavPath,
      durationSec: probe.durationSec,
      captionMode: captionMode === 'english_to_tanglish' ? 'english_to_tanglish' : 'tanglish_spoken',
      removeSilences: removeSilences !== false,
      silences,
    });

    fs.unlink(audioWavPath, () => {});
    res.json({ project, probe });
  } catch (err) {
    console.error('Reanalyze error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to re-analyze video',
    });
  }
});

/**
 * Start MP4 Export via Remotion Renderer
 */
app.post('/api/render', (req, res) => {
  const { project } = req.body as { project?: ReelProject };
  if (!project || !Array.isArray(project.segments)) {
    res.status(400).json({ error: 'Invalid project payload' });
    return;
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

  // Run render asynchronously
  renderReelToMp4(project, outputPath, PORT, (patch) => {
    const prev = renderJobs.get(jobId);
    if (prev) {
      renderJobs.set(jobId, { ...prev, ...patch });
    }
  });

  res.json({ jobId });
});

app.get('/api/render/:jobId', (req, res) => {
  const job = renderJobs.get(req.params.jobId);
  if (!job) {
    res.status(404).json({ error: 'Render job not found' });
    return;
  }
  res.json(job);
});

// Serve built frontend in production
const distDir = path.resolve(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`🎬 Tanglish Reel Studio API running at http://localhost:${PORT}`);
});
