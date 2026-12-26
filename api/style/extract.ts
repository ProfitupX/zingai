import type { VercelRequest, VercelResponse } from '@vercel/node';
import { extractStyleFromKeyframesBase64 } from '../../server/serverlessStyleExtractor.js';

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
    const body = (req.body || {}) as { framesBase64?: string[] };
    if (!Array.isArray(body.framesBase64) || body.framesBase64.length === 0) {
      res.status(400).json({ error: 'framesBase64 array is required' });
      return;
    }

    const style = await extractStyleFromKeyframesBase64(body.framesBase64);
    res.status(200).json({ style });
  } catch (err) {
    console.error('Vercel reference style extract error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to extract reference style',
    });
  }
}
