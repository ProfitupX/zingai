import type { VercelRequest, VercelResponse } from '@vercel/node';
import { generateRuntimeMotionScenesCore } from '../server/serverlessDirector.js';
import { DEFAULT_STYLE_DNA, StyleDNA, TimelineSegment } from '../src/types/timeline.js';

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
    const apiKey = process.env.GEMINI_API_KEY || '';
    const body = (req.body || {}) as {
      segments?: TimelineSegment[];
      briefs?: Record<string, string>;
      imageQueries?: Record<string, string>;
      videoQueries?: Record<string, string>;
      style?: StyleDNA;
    };

    if (!Array.isArray(body.segments)) {
      res.status(400).json({ error: 'segments array is required' });
      return;
    }

    const segmentsCopy = JSON.parse(JSON.stringify(body.segments)) as TimelineSegment[];
    const briefsMap = new Map<string, string>(Object.entries(body.briefs || {}));
    const queriesMap = new Map<string, string>(Object.entries(body.imageQueries || {}));
    const videoQueriesMap = new Map<string, string>(Object.entries(body.videoQueries || {}));
    const style = { ...DEFAULT_STYLE_DNA, ...(body.style || {}) };

    await generateRuntimeMotionScenesCore(
      apiKey,
      segmentsCopy,
      briefsMap,
      style,
      queriesMap,
      videoQueriesMap
    );

    const scenesById: Record<string, TimelineSegment['runtimeMotion']> = {};
    for (const seg of segmentsCopy) {
      if (seg.type === 'motion_highlight' && seg.runtimeMotion) {
        scenesById[seg.id] = seg.runtimeMotion;
      }
    }

    res.status(200).json({ scenesById });
  } catch (err) {
    console.error('Vercel motion API error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to generate motion scenes',
    });
  }
}
