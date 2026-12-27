/**
 * Resilient multi-model Gemini configuration.
 * Uses a fast, verified free-tier fallback chain instead of locking onto a single model,
 * capping attempts cleanly at 3 healthy candidates so transient rate limits or 503s recover smoothly.
 */
export const DEFAULT_GEMINI_MODEL_CHAIN = [
  'gemini-3-flash-preview',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
] as const;

export function getGeminiModelChain(preferredModel?: string): string[] {
  const envPrimary = (process.env.GEMINI_MODEL || '').trim();
  const raw = [
    preferredModel?.trim(),
    envPrimary,
    ...DEFAULT_GEMINI_MODEL_CHAIN,
  ].filter((m): m is string => Boolean(m));

  return raw.filter((m, idx, arr) => arr.indexOf(m) === idx).slice(0, 3);
}

export const PRIMARY_GEMINI_MODEL = getGeminiModelChain()[0] || 'gemini-3-flash-preview';

export function parseGeminiJson(rawText: string): any {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

/**
 * Calls Gemini with multi-model fallback across healthy free-tier candidates
 * and strips incompatible thinkingConfig automatically on 400.
 */
export async function callGeminiWithFallback(
  apiKey: string,
  bodyObj: any,
  timeoutMs = 24000,
  preferredModel?: string
): Promise<any> {
  const modelsToTry = getGeminiModelChain(preferredModel);
  let lastError = '';

  for (const model of modelsToTry) {
    let requestBody = bodyObj;

    for (let attempt = 0; attempt < 2; attempt++) {
      let response: Response;
      try {
        response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          {
            method: 'POST',
            signal: AbortSignal.timeout(timeoutMs),
            headers: {
              'Content-Type': 'application/json',
              'X-goog-api-key': apiKey,
            },
            body: JSON.stringify(requestBody),
          }
        );
      } catch (err) {
        lastError = `Request error on ${model}: ${(err as Error).message}`;
        break;
      }

      if (response.ok) {
        return response.json();
      }

      const errText = await response.text();
      lastError = `Gemini API error (${response.status} on ${model}): ${errText}`;

      if (
        attempt === 0 &&
        response.status === 400 &&
        /thinking/i.test(errText) &&
        requestBody?.generationConfig?.thinkingConfig
      ) {
        const cloned = JSON.parse(JSON.stringify(requestBody));
        delete cloned.generationConfig.thinkingConfig;
        requestBody = cloned;
        continue;
      }

      const shouldTryNextModel =
        response.status === 403 ||
        response.status === 404 ||
        response.status === 429 ||
        response.status === 500 ||
        response.status === 503 ||
        (response.status === 400 &&
          /free tier|not available|not supported|permission|quota|billing/i.test(errText));

      if (!shouldTryNextModel) {
        throw new Error(lastError);
      }

      await new Promise((r) => setTimeout(r, 350));
      break;
    }
  }

  throw new Error(lastError || 'All Gemini fallback models failed');
}
