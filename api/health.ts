import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getGeminiModelChain, PRIMARY_GEMINI_MODEL } from '../server/geminiConfig.js';

export default function handler(_req: VercelRequest, res: VercelResponse) {
  res.status(200).json({
    ok: true,
    mode: 'saas',
    serverless: true,
    model: PRIMARY_GEMINI_MODEL,
    fallbackModels: getGeminiModelChain(),
  });
}
