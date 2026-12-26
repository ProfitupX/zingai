import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  generateCaptionsTimelineFromAudio,
  SilenceGap,
  SpeechWindow,
} from '../server/serverlessDirector.js';
import { CaptionMode, DEFAULT_STYLE_DNA, StyleDNA } from '../src/types/timeline.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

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

    res.status(200).json(result);
  } catch (err) {
    console.error('Vercel captions API error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to transcribe and cut Reel',
    });
  }
}
