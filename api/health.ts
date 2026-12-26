import type { VercelRequest, VercelResponse } from '@vercel/node';

export default function handler(_req: VercelRequest, res: VercelResponse) {
  res.status(200).json({
    ok: true,
    mode: 'saas',
    serverless: true,
    model: process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite',
  });
}
