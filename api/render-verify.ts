import type { VercelRequest, VercelResponse } from '@vercel/node';
import { verifyUserVideoUnlockToken } from '../server/supabaseAdmin.js';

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

    res.status(200).json(result);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to verify payment unlock',
    });
  }
}
