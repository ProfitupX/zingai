import type { VercelRequest, VercelResponse } from '@vercel/node';

const ALLOWED_MEDIA_HOSTS = [
  'pexels.com',
  'cdn.pixabay.com',
  'pixabay.com',
  'upload.wikimedia.org',
  'commons.wikimedia.org',
  'archive.org',
];

function isAllowedMediaUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    const host = u.hostname.toLowerCase();
    return ALLOWED_MEDIA_HOSTS.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
  } catch {
    return false;
  }
}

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

  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  if (!rawUrl || !isAllowedMediaUrl(rawUrl)) {
    res.status(400).json({ error: 'Invalid or disallowed media URL' });
    return;
  }

  try {
    const headers: Record<string, string> = {
      'User-Agent': 'ZingAIStudio/1.0 (+https://zingaiedit.vercel.app)',
    };
    if (typeof req.headers.range === 'string') {
      headers.Range = req.headers.range;
    }

    const upstream = await fetch(rawUrl, {
      headers,
      redirect: 'follow',
      signal: AbortSignal.timeout(15000),
    });

    if (!upstream.ok && upstream.status !== 206) {
      res.status(upstream.status).end();
      return;
    }

    const ct = upstream.headers.get('content-type') || 'video/mp4';
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Content-Type', ct);
    res.setHeader('Cache-Control', 'public, max-age=86400');

    const len = upstream.headers.get('content-length');
    if (len) res.setHeader('Content-Length', len);
    const contentRange = upstream.headers.get('content-range');
    if (contentRange) res.setHeader('Content-Range', contentRange);

    const buf = Buffer.from(await upstream.arrayBuffer());
    res.status(upstream.status).send(buf);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Media proxy failed',
    });
  }
}
