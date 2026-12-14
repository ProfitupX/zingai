import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';
import {
  CaptionMode,
  CaptionWord,
  DEFAULT_STYLE_CONFIG,
  ReelProject,
  TimelineSegment,
  WordStyle,
} from '../src/types/timeline';
import { SilenceGap } from './mediaProcessor';

interface GeminiDirectorInput {
  projectId: string;
  title: string;
  videoUrl: string;
  sourceVideoPath: string;
  audioWavPath: string;
  durationSec: number;
  captionMode: CaptionMode;
  removeSilences: boolean;
  silences: SilenceGap[];
}

const VALID_WORD_STYLES: WordStyle[] = [
  'regular',
  'bold',
  'red_box',
  'script',
  'bold_underline',
];

function buildPrompt(
  durationSec: number,
  captionMode: CaptionMode,
  silences: SilenceGap[]
): string {
  const modeInstructions =
    captionMode === 'tanglish_spoken'
      ? `CAPTION MODE: "tanglish_spoken"
- Listen to the speech (Tamil, Tanglish, or English-mixed Tamil) and transcribe it into crisp, natural **Tanglish** (Tamil words written in English letters + natural English buzzwords like "scripting", "content", "reel", "followers", "growth", "secret", "focus").
- Example: "Scripting thaan unga content-a hold pannudha? Indha video ungaluku thaan!"`
      : `CAPTION MODE: "english_to_tanglish"
- CRITICAL: DO NOT copy pure English sentences! You MUST translate/adapt the spoken English into conversational, high-energy **Tanglish** (Tamil words written in English letters mixed with English punch words).
- Every A-Roll phrase MUST include Tamil words like "thaan", "unga", "namma", "ippo", "pannudha", "irukku", "aana", "epdi", "solren", "paaru", "pannunga".
- Example: "If scripting is holding your content back, this video is for you" -> "Scripting thaan unga content-a hold pannudha? Indha video ungalukku thaan!"
- Example: "Don't forget to follow and share" -> "Follow pannunga & unga friends-ku share pannunga!"`;

  const silenceInfo =
    silences.length > 0
      ? `Detected silence gaps (>0.4s) in raw audio: ${JSON.stringify(
          silences.map((s) => ({ start: +s.startSec.toFixed(2), end: +s.endSec.toFixed(2) }))
        )}.`
      : 'No long silence gaps detected.';

  return `You are an elite Instagram Reels AI Video Editor & Motion Graphics Director.
Analyze this audio track (total duration: ${durationSec.toFixed(2)} seconds).
${silenceInfo}

${modeInstructions}

YOUR JOB: Turn this talking-head video into a high-retention minimalist editorial Reel matching this exact visual system:
1. Segment the entire timeline from 0.00s to ${durationSec.toFixed(2)}s into contiguous segments (no gaps or overlaps).
   - Most segments are "a_roll" (talking head with subtle zoom punch-ins like zoomFrom: 1.0, zoomTo: 1.06, alternating slightly per cut).
   - Choose 2 to 4 HIGH-IMPACT moments (numbers/stats like "10K", "₹50K", "100%", key topic reveals, or punchline takeaways) to become "white_card" motion-graphic interstitials (each 1.4s to 2.6s long) while the speaker's voice continues underneath!
2. White Card variants (pick what fits best):
   - "stat_3d_card": When a number, money figure, follower count, percentage, or multiplier is mentioned. Set cardData.heroStat (short like "10K", "$15K", "3X", "90%"), topText (2-3 words), bottomText (2-4 words), showGrid: true.
   - "red_bar_card": For bold statement emphasis. Set cardData.topText (optional 2-3 words), highlightText (1-3 power words for the crimson red wipe bar), bottomText (optional 2-4 words), showGrid: false or true.
   - "icon_card": For topic concepts (scripting, growth, time, mic, idea, viral). Set cardData.icon ("document_search" | "rocket" | "sparkles" | "mic" | "clock" | "trending_up" | "lightbulb" | "fire"), highlightText (1-2 words), bottomText (2-4 words), showGrid: false.
   - "editorial_mix": Mixed cursive + bold red bar (set scriptText: 1 cursive word, topText: 1-2 connecting words, highlightText: 2 power words, bottomText: optional).
3. Word-level Kinetic Captions on "a_roll" segments:
   - Every spoken word must have accurate startSec & endSec inside its segment.
   - Assign "style" smartly for visual rhythm (NEVER make every word red_box):
     * ~65% "regular" (connecting Tanglish words)
     * ~12% "bold" (important verbs/nouns)
     * ~10% "red_box" (1 key power word per 1-2 sentences)
     * ~8% "script" (emotional/hook accent words)
     * ~5% "bold_underline" (opening hook keyword or core topic word)
4. Transitions & SFX:
   - Use transitionIn: "light_sweep" and sfxIn: "whoosh_pop" when entering a "white_card".
   - Use transitionIn: "none" (snappy jump-cut) and sfxIn: "none" or "pop" when returning to "a_roll".

Return ONLY valid JSON matching this exact schema (no markdown fences):
{
  "title": "Short catchy Reel title in Tanglish",
  "segments": [
    {
      "type": "a_roll" | "white_card",
      "startSec": number,
      "endSec": number,
      "zoomFrom": number,
      "zoomTo": number,
      "transitionIn": "none" | "light_sweep" | "whip_zoom" | "flash_cut",
      "sfxIn": "none" | "whoosh" | "pop" | "shutter" | "whoosh_pop",
      "words": [
        { "text": string, "startSec": number, "endSec": number, "style": "regular" | "bold" | "red_box" | "script" | "bold_underline" }
      ],
      "cardData": {
        "variant": "red_bar_card" | "stat_3d_card" | "icon_card" | "editorial_mix",
        "showGrid": boolean,
        "topText": string,
        "scriptText": string,
        "highlightText": string,
        "heroStat": string,
        "bottomText": string,
        "icon": "document_search" | "rocket" | "sparkles" | "mic" | "clock" | "trending_up" | "lightbulb" | "fire"
      }
    }
  ]
}`;
}

function sanitizeSegments(
  rawSegments: any[],
  durationSec: number,
  removeSilences: boolean,
  silences: SilenceGap[]
): { segments: TimelineSegment[]; finalDurationSec: number } {
  if (!Array.isArray(rawSegments) || rawSegments.length === 0) {
    return {
      finalDurationSec: durationSec,
      segments: [
        {
          id: uuidv4(),
          type: 'a_roll',
          startSec: 0,
          endSec: durationSec,
          sourceStartSec: 0,
          sourceEndSec: durationSec,
          zoomFrom: 1.0,
          zoomTo: 1.05,
          transitionIn: 'none',
          sfxIn: 'none',
          words: [],
        },
      ],
    };
  }

  // First normalize raw source timestamps contiguously
  const sorted = [...rawSegments].sort((a, b) => Number(a.startSec) - Number(b.startSec));
  let cursor = 0;

  const baseSegments: TimelineSegment[] = sorted.map((seg, idx) => {
    const isLast = idx === sorted.length - 1;
    const rawStart = Math.max(cursor, Math.min(durationSec - 0.1, Number(seg.startSec) || cursor));
    const rawEnd = isLast
      ? durationSec
      : Math.max(rawStart + 0.35, Math.min(durationSec, Number(seg.endSec) || rawStart + 1.5));

    const start = idx === 0 ? 0 : rawStart;
    cursor = rawEnd;

    const words: CaptionWord[] = Array.isArray(seg.words)
      ? seg.words
          .filter((w: any) => w && typeof w.text === 'string' && w.text.trim())
          .map((w: any) => {
            const ws = Math.max(start, Math.min(rawEnd - 0.05, Number(w.startSec) || start));
            const we = Math.max(ws + 0.08, Math.min(rawEnd, Number(w.endSec) || ws + 0.25));
            const style: WordStyle = VALID_WORD_STYLES.includes(w.style)
              ? w.style
              : 'regular';
            return {
              id: uuidv4(),
              text: String(w.text).trim(),
              startSec: +ws.toFixed(3),
              endSec: +we.toFixed(3),
              style,
            };
          })
      : [];

    const segType = seg.type === 'white_card' && seg.cardData ? 'white_card' : 'a_roll';

    return {
      id: uuidv4(),
      type: segType,
      startSec: +start.toFixed(3),
      endSec: +rawEnd.toFixed(3),
      sourceStartSec: +start.toFixed(3),
      sourceEndSec: +rawEnd.toFixed(3),
      zoomFrom: typeof seg.zoomFrom === 'number' ? seg.zoomFrom : idx % 2 === 0 ? 1.0 : 1.04,
      zoomTo: typeof seg.zoomTo === 'number' ? seg.zoomTo : idx % 2 === 0 ? 1.06 : 1.0,
      transitionIn: seg.transitionIn || (segType === 'white_card' ? 'light_sweep' : 'none'),
      sfxIn: seg.sfxIn || (segType === 'white_card' ? 'whoosh_pop' : 'none'),
      words,
      cardData:
        segType === 'white_card'
          ? {
              variant: seg.cardData?.variant || 'red_bar_card',
              showGrid: Boolean(seg.cardData?.showGrid ?? true),
              topText: seg.cardData?.topText || '',
              scriptText: seg.cardData?.scriptText || '',
              highlightText: seg.cardData?.highlightText || 'Key Point',
              heroStat: seg.cardData?.heroStat || '',
              bottomText: seg.cardData?.bottomText || '',
              icon: seg.cardData?.icon || 'sparkles',
            }
          : undefined,
    };
  });

  // Optionally trim long silence gaps (>0.6s) inside A-roll segments cleanly
  // For rock-solid audio sync in MVP, keep 1:1 source mapping unless silence is huge at start/end
  if (removeSilences && silences.length > 0) {
    const leadingSilence = silences.find((s) => s.startSec < 0.15 && s.durationSec > 0.35);
    if (leadingSilence && baseSegments[0] && baseSegments[0].sourceEndSec - leadingSilence.endSec > 0.5) {
      const trim = Math.max(0, leadingSilence.endSec - 0.12);
      baseSegments[0].sourceStartSec = +trim.toFixed(3);
      const shift = trim;
      baseSegments[0].endSec = +(baseSegments[0].endSec - shift).toFixed(3);
      for (const w of baseSegments[0].words) {
        w.startSec = Math.max(0, +(w.startSec - shift).toFixed(3));
        w.endSec = Math.max(w.startSec + 0.08, +(w.endSec - shift).toFixed(3));
      }
      for (let i = 1; i < baseSegments.length; i++) {
        baseSegments[i].startSec = +(baseSegments[i].startSec - shift).toFixed(3);
        baseSegments[i].endSec = +(baseSegments[i].endSec - shift).toFixed(3);
        for (const w of baseSegments[i].words) {
          w.startSec = +(w.startSec - shift).toFixed(3);
          w.endSec = +(w.endSec - shift).toFixed(3);
        }
      }
    }
  }

  const finalDurationSec =
    baseSegments[baseSegments.length - 1]?.endSec || durationSec;

  return { segments: baseSegments, finalDurationSec };
}

async function callGeminiWithRetry(
  apiKey: string,
  primaryModel: string,
  bodyObj: unknown
): Promise<any> {
  const modelsToTry = [
    primaryModel,
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash-lite',
    'gemini-flash-lite-latest',
    'gemini-4-hydrogen',
  ].filter((m, i, arr) => arr.indexOf(m) === i);
  let lastError = '';

  for (const model of modelsToTry) {
    let response: Response;
    try {
      response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          signal: AbortSignal.timeout(28000),
          headers: {
            'Content-Type': 'application/json',
            'X-goog-api-key': apiKey,
          },
          body: JSON.stringify(bodyObj),
        }
      );
    } catch (err) {
      lastError = `Request error on ${model}: ${(err as Error).message}`;
      console.warn(`${lastError}; switching to next model...`);
      continue;
    }

    if (response.ok) {
      console.log(`✅ Gemini Director succeeded with model: ${model}`);
      return response.json();
    }

    const errText = await response.text();
    lastError = `Gemini API error (${response.status} on ${model}): ${errText}`;
    const shouldTryNextModel =
      response.status === 404 || response.status === 503 || response.status === 429;

    if (!shouldTryNextModel) {
      throw new Error(lastError);
    }

    console.warn(`${model} returned ${response.status}; switching to next model...`);
    await new Promise((r) => setTimeout(r, 500));
  }

  throw new Error(lastError);
}

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  required: ['title', 'segments'],
  properties: {
    title: { type: 'STRING' },
    segments: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['type', 'startSec', 'endSec', 'transitionIn', 'sfxIn', 'words'],
        properties: {
          type: { type: 'STRING', enum: ['a_roll', 'white_card'] },
          startSec: { type: 'NUMBER' },
          endSec: { type: 'NUMBER' },
          zoomFrom: { type: 'NUMBER' },
          zoomTo: { type: 'NUMBER' },
          transitionIn: {
            type: 'STRING',
            enum: ['none', 'light_sweep', 'whip_zoom', 'flash_cut'],
          },
          sfxIn: {
            type: 'STRING',
            enum: ['none', 'whoosh', 'pop', 'shutter', 'whoosh_pop'],
          },
          words: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              required: ['text', 'startSec', 'endSec', 'style'],
              properties: {
                text: { type: 'STRING' },
                startSec: { type: 'NUMBER' },
                endSec: { type: 'NUMBER' },
                style: {
                  type: 'STRING',
                  enum: ['regular', 'bold', 'red_box', 'script', 'bold_underline'],
                },
              },
            },
          },
          cardData: {
            type: 'OBJECT',
            required: ['variant', 'showGrid', 'highlightText', 'topText', 'bottomText'],
            properties: {
              variant: {
                type: 'STRING',
                enum: ['red_bar_card', 'stat_3d_card', 'icon_card', 'editorial_mix'],
              },
              showGrid: { type: 'BOOLEAN' },
              topText: { type: 'STRING' },
              scriptText: { type: 'STRING' },
              highlightText: { type: 'STRING' },
              heroStat: { type: 'STRING' },
              bottomText: { type: 'STRING' },
              icon: {
                type: 'STRING',
                enum: [
                  'document_search',
                  'rocket',
                  'sparkles',
                  'mic',
                  'clock',
                  'trending_up',
                  'lightbulb',
                  'fire',
                ],
              },
            },
          },
        },
      },
    },
  },
};

export async function generateTanglishEditWithGemini(
  input: GeminiDirectorInput
): Promise<ReelProject> {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';

  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is missing in .env');
  }

  const audioBuffer = fs.readFileSync(input.audioWavPath);
  const audioBase64 = audioBuffer.toString('base64');

  const prompt = buildPrompt(input.durationSec, input.captionMode, input.silences);

  const json = await callGeminiWithRetry(apiKey, model, {
    contents: [
      {
        parts: [
          {
            inlineData: {
              mimeType: 'audio/wav',
              data: audioBase64,
            },
          },
          {
            text: prompt,
          },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.3,
      responseMimeType: 'application/json',
      responseSchema: RESPONSE_SCHEMA,
      thinkingConfig: {
        thinkingLevel: 'low',
      },
    },
  });
  const textContent = json?.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!textContent) {
    throw new Error('Gemini API returned empty content');
  }

  let parsed: any;
  try {
    const cleaned = textContent
      .replace(/^```json\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    parsed = JSON.parse(cleaned);
  } catch (err) {
    throw new Error(`Failed to parse Gemini JSON output: ${(err as Error).message}`);
  }

  const { segments, finalDurationSec } = sanitizeSegments(
    parsed.segments,
    input.durationSec,
    input.removeSilences,
    input.silences
  );

  return {
    id: input.projectId,
    title: parsed.title || input.title || 'Tanglish Editorial Reel',
    videoUrl: input.videoUrl,
    sourceVideoPath: input.sourceVideoPath,
    fps: 30,
    width: 1080,
    height: 1920,
    durationSec: finalDurationSec,
    sourceDurationSec: input.durationSec,
    captionMode: input.captionMode,
    style: { ...DEFAULT_STYLE_CONFIG },
    segments,
  };
}
