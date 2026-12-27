import type { VercelRequest, VercelResponse } from '@vercel/node';
import { resolvePixabayVideoAsset } from '../server/pixabayMedia.js';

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
    const asset = await resolvePixabayVideoAsset(query, seed, 3_900_000);
    if (!asset) {
      res.status(404).json({ error: 'No Pixabay / open-source B-roll video available' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=300');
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
}
