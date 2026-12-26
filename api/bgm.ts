import type { VercelRequest, VercelResponse } from '@vercel/node';
import { resolveOpenSourceBgmTrack } from '../server/openSourceBgm.js';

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

  const mood = typeof req.query.mood === 'string' ? req.query.mood.trim() : 'chill lofi';
  const seed = typeof req.query.seed === 'string' ? req.query.seed.trim() : String(Date.now());

  try {
    const track = await resolveOpenSourceBgmTrack(mood, seed, 4_000_000);
    if (!track) {
      res.status(404).json({ error: 'No open-source BGM track available right now' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=300');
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
}
