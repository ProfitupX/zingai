import type { VercelRequest, VercelResponse } from '@vercel/node';
import { generateRuntimeMotionScenesCore } from '../../server/serverlessDirector.js';
import { DEFAULT_STYLE_DNA, StyleDNA, TimelineSegment } from '../../src/types/timeline.js';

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
    const { segment, brief, imageQuery, style } = (req.body || {}) as {
      segment?: TimelineSegment;
      brief?: string;
      imageQuery?: string;
      style?: StyleDNA;
    };

    if (!segment) {
      res.status(400).json({ error: 'Segment payload is required' });
      return;
    }

    const resolvedStyle = { ...DEFAULT_STYLE_DNA, ...(style || {}) };
    const nextImageQuery =
      typeof imageQuery === 'string' ? imageQuery.trim() : segment.runtimeMotion?.mediaQuery;
    const segClone: TimelineSegment = {
      ...segment,
      type: 'motion_highlight',
      runtimeMotion: {
        mode: segment.runtimeMotion?.mode || 'split_pip',
        label: brief?.trim() || segment.runtimeMotion?.label || 'Motion Highlight',
        bgColor: segment.runtimeMotion?.bgColor || resolvedStyle.cardBgColor || '#17143A',
        headline: brief?.trim() || segment.runtimeMotion?.headline || segment.runtimeMotion?.label,
        subline: segment.runtimeMotion?.subline,
        metricValue: segment.runtimeMotion?.metricValue,
        badgeText: segment.runtimeMotion?.badgeText,
        mediaQuery: nextImageQuery,
        imageUrl: typeof imageQuery === 'string' ? undefined : segment.runtimeMotion?.imageUrl,
        secondaryImageUrl:
          typeof imageQuery === 'string' ? undefined : segment.runtimeMotion?.secondaryImageUrl,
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
      imgQueries.set(segClone.id, imageQuery.trim());
    }

    await generateRuntimeMotionScenesCore(apiKey, [segClone], briefs, resolvedStyle, imgQueries);
    res.status(200).json({ runtimeMotion: segClone.runtimeMotion });
  } catch (err) {
    console.error('Vercel regenerate motion API error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to regenerate motion illustration',
    });
  }
}
