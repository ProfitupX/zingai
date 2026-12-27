import { NANO_BANANA_IMAGE_MODEL } from './geminiConfig.js';

export interface NanoBananaGeneratedImage {
  dataUrl: string;
  mimeType: string;
  promptUsed: string;
  model: string;
}

/**
 * Generates an editorial visual artwork exclusively using Google's Nano Banana model.
 * Throws a clear, actionable error if the configured GEMINI_API_KEY lacks image-gen billing quota.
 */
export async function generateNanoBananaImage(params: {
  apiKey: string;
  subjectPrompt: string;
  spokenContext?: string;
  aspectRatio?: '1:1' | '9:16' | '4:5';
  paletteColors?: { bg?: string; primary?: string; secondary?: string };
  colorGrade?: string;
}): Promise<NanoBananaGeneratedImage> {
  const {
    apiKey,
    subjectPrompt,
    spokenContext = '',
    aspectRatio = '1:1',
    paletteColors,
    colorGrade = 'editorial crisp',
  } = params;

  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is missing.');
  }

  const model = NANO_BANANA_IMAGE_MODEL;
  const fullPrompt = `Create a high-impact vertical-reel editorial visual artwork for: ${subjectPrompt}.
Spoken context: "${spokenContext.slice(0, 140)}".
Visual direction: ${colorGrade}, sleek studio composition, crisp subject clarity, no cluttered text overlays, no watermarks.
Color harmony hints: backdrop ${paletteColors?.bg || '#17143A'}, accent ${paletteColors?.primary || '#6B2CF5'}, highlight ${paletteColors?.secondary || '#BFFF0A'}.`;

  // 1. Primary call via standard generateContent with IMAGE modality + aspectRatio
  const gcRes = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      signal: AbortSignal.timeout(35000),
      headers: {
        'Content-Type': 'application/json',
        'X-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: fullPrompt }] }],
        generationConfig: {
          responseModalities: ['IMAGE'],
          imageConfig: {
            aspectRatio,
          },
        },
      }),
    }
  );

  if (gcRes.ok) {
    const gcJson = (await gcRes.json()) as any;
    const parts: any[] = gcJson?.candidates?.[0]?.content?.parts || [];
    const imgPart = parts.find((p) => p?.inlineData?.data);
    if (imgPart?.inlineData?.data) {
      const mimeType = imgPart.inlineData.mimeType || 'image/png';
      return {
        dataUrl: `data:${mimeType};base64,${imgPart.inlineData.data}`,
        mimeType,
        promptUsed: subjectPrompt,
        model,
      };
    }
  } else {
    const errText = await gcRes.text();
    if (gcRes.status === 429 && /limit:\s*0|free_tier|quota/i.test(errText)) {
      throw new Error(
        `Nano Banana (${model}) requires a billing-enabled Google AI Studio API key (current Free Tier quota limit is 0). Enable billing or switch API key.`
      );
    }

    // Only retry via Interactions REST format if generateContent rejected responseModalities/imageConfig payload
    if (gcRes.status === 400) {
      const intRes = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
        method: 'POST',
        signal: AbortSignal.timeout(35000),
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
          'Api-Revision': '2026-05-20',
        },
        body: JSON.stringify({
          model,
          input: fullPrompt,
          response_format: {
            type: 'image',
            aspect_ratio: aspectRatio,
          },
        }),
      });
      if (intRes.ok) {
        const intJson = (await intRes.json()) as any;
        const outImg = intJson?.output_image || intJson?.outputs?.find((o: any) => o?.data);
        if (outImg?.data) {
          const mimeType = outImg.mime_type || 'image/png';
          return {
            dataUrl: `data:${mimeType};base64,${outImg.data}`,
            mimeType,
            promptUsed: subjectPrompt,
            model,
          };
        }
      } else {
        const intErr = await intRes.text();
        if (intRes.status === 429 && /limit:\s*0|free_tier|quota/i.test(intErr)) {
          throw new Error(
            `Nano Banana (${model}) requires a billing-enabled Google AI Studio API key (Free Tier quota limit is 0).`
          );
        }
        throw new Error(`Nano Banana error (${intRes.status}): ${intErr.slice(0, 200)}`);
      }
    }

    throw new Error(`Nano Banana (${model}) failed (${gcRes.status}): ${errText.slice(0, 220)}`);
  }

  throw new Error(`Nano Banana (${model}) returned no image data.`);
}
