/**
 * Single unified Gemini model configuration.
 * Uses ONE verified free-tier multimodal model across Reference extraction, ASR,
 * Director cut/angle planning, Runtime transitions/effects, and AI motion graphics,
 * plus Nano Banana strictly for AI image generation.
 */
export const SINGLE_GEMINI_MODEL =
  (process.env.GEMINI_MODEL || '').trim() || 'gemini-3-flash-preview';

export const NANO_BANANA_IMAGE_MODEL =
  (process.env.GEMINI_IMAGE_MODEL || '').trim() || 'gemini-nano-banana-2.1';

export function parseGeminiJson(rawText: string): any {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

/**
 * Calls the single configured Gemini model with clean transient-error retry only
 * (never hops across multiple free-tier models or burns extra quota slots).
 */
export async function callSingleGeminiModel(
  apiKey: string,
  bodyObj: any,
  timeoutMs = 24000
): Promise<any> {
  const model = SINGLE_GEMINI_MODEL;
  let requestBody = bodyObj;
  let lastError = '';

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
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 700));
        continue;
      }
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

    if ((response.status === 429 || response.status === 503 || response.status === 500) && attempt === 0) {
      await new Promise((r) => setTimeout(r, 950));
      continue;
    }

    throw new Error(lastError);
  }

  throw new Error(lastError);
}
