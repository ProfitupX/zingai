import type { VercelRequest, VercelResponse } from '@vercel/node';
import { resolveOpenSourceVideoAsset } from '../server/openSourceMedia.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.status(204).end();
    return;
  }
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const query = typeof req.query.q === 'string' ? req.query.q.trim() : 'tech kinetic motion';
  const seed = typeof req.query.seed === 'string' ? req.query.seed.trim() : String(Date.now());

  try {
    const asset = await resolveOpenSourceVideoAsset(query, seed, 4_000_000);
    if (!asset) {
      res.status(404).json({ error: 'No open-source B-roll video available' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json({
      ok: true,
      videoUrl: `/api/media-proxy?url=${encodeURIComponent(asset.url)}`,
      directUrl: asset.url,
      title: asset.title,
      sourceName: asset.sourceName,
      license: asset.license,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Open-source B-roll video lookup failed',
    });
  }
}
