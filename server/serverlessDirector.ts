import crypto from 'node:crypto';
import {
  buildStyledVectorFallback,
  extractSpokenMetricToken,
  pickDefaultTemplateForStyle,
} from '../src/lib/motionFallback.js';
import { ensureMixedTypography } from '../src/types/captionTemplates.js';
import { WORLDWIDE_EDITING_PRESETS } from '../src/types/editingStyles.js';
import { resolveLanguagePreset } from '../src/types/languages.js';
import {
  CaptionMode,
  CaptionWord,
  CustomBgmSpec,
  DEFAULT_STYLE_DNA,
  ReelProject,
  StyleDNA,
  TimelineSegment,
  TransitionType,
  VisualTemplateId,
  WordStyle,
} from '../src/types/timeline.js';
import {
  BatchPhotoQueryItem,
  fetchBatchPhotosWithVision,
} from './serverlessImages.js';

export interface SilenceGap {
  startSec: number;
  endSec: number;
  durationSec: number;
}

export interface SpeechWindow {
  startSec: number;
  endSec: number;
}

export interface ServerlessCaptionsInput {
  projectId?: string;
  title: string;
  audioBase64: string;
  mimeType: string;
  durationSec: number;
  speechWindows: SpeechWindow[];
  silences: SilenceGap[];
  languageId: string;
  customLanguageName?: string;
  captionMode: CaptionMode;
  style: StyleDNA;
  editingStyleId?: string;
  removeSilences: boolean;
}

export interface RawTimedWord {
  text: string;
  startSec: number;
  endSec: number;
}

export const VALID_WORD_STYLES: WordStyle[] = [
  'regular',
  'bold',
  'highlight_box',
  'lime_sticker',
  'pink_glow',
  'serif_italic',
  'script',
  'underline',
  'circle_sketch',
  'outline_stroke',
  'gradient_text',
  'mono_badge',
  'marker_highlight',
  'shadow_3d',
];

export const VALID_VISUAL_TEMPLATES: VisualTemplateId[] = [
  'photo_spotlight',
  'broll_footage',
  'collage_triptych',
  'grid_stat_card',
  'red_marker_statement',
  'progress_checklist',
  'split_comparison_vs',
  'minimal_typographic_cut',
];

const VALID_TRANSITIONS: TransitionType[] = [
  'none',
  'light_sweep',
  'whip_zoom',
  'flash_cut',
  'accent_wipe',
  'slide_up_card',
  'zoom_burst',
  'glitch_cut',
];

const MAX_MOTION_DURATION_SEC = 2.5;

function makeId(): string {
  return crypto.randomUUID();
}

export function parseGeminiJson(rawText: string): any {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

export async function callGeminiWithRetry(
  apiKey: string,
  primaryModel: string,
  bodyObj: any,
  fallbackChain = [
    primaryModel,
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
  ],
  timeoutMs = 45000
): Promise<any> {
  // Cap to at most 3 distinct healthy models so 1 prompt never snowballs into 10+ quota hits
  const modelsToTry = fallbackChain
    .filter((m, i, arr) => Boolean(m) && arr.indexOf(m) === i)
    .slice(0, 3);
  let lastError = '';

  for (const model of modelsToTry) {
    let requestBody = bodyObj;
    for (let attempt = 0; attempt < 2; attempt++) {
      let response: Response;
      try {
        response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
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

      await new Promise((r) => setTimeout(r, 450));
      break;
    }
  }

  throw new Error(lastError);
}

const STAGE1A_ASR_SCHEMA = {
  type: 'OBJECT',
  required: ['words'],
  properties: {
    words: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['text', 'startSec', 'endSec'],
        properties: {
          text: { type: 'STRING' },
          startSec: { type: 'NUMBER' },
          endSec: { type: 'NUMBER' },
        },
      },
    },
  },
};

const STAGE1B_DIRECTOR_SCHEMA = {
  type: 'OBJECT',
  required: [
    'title',
    'rawMaterialsPlan',
    'chosenEditingStyleId',
    'discardWordIndices',
    'customBgmSpec',
    'wordStyles',
    'segments',
  ],
  properties: {
    title: { type: 'STRING' },
    rawMaterialsPlan: { type: 'STRING' },
    chosenEditingStyleId: {
      type: 'STRING',
      enum: WORLDWIDE_EDITING_PRESETS.map((p) => p.id),
    },
    discardWordIndices: {
      type: 'ARRAY',
      items: { type: 'INTEGER' },
    },
    customBgmSpec: {
      type: 'OBJECT',
      required: ['moodLabel', 'bpm', 'instrument', 'drumStyle', 'brightness', 'chords', 'arpOffsets'],
      properties: {
        moodLabel: { type: 'STRING' },
        bpm: { type: 'NUMBER' },
        instrument: {
          type: 'STRING',
          enum: ['warm_rhodes', 'pluck_marimba', 'analog_pad', 'piano_felt'],
        },
        drumStyle: {
          type: 'STRING',
          enum: ['soft_lofi', 'minimal_click', 'cinematic_boom', 'none'],
        },
        brightness: { type: 'NUMBER' },
        chords: { type: 'ARRAY', items: { type: 'ARRAY', items: { type: 'NUMBER' } } },
        arpOffsets: { type: 'ARRAY', items: { type: 'NUMBER' } },
      },
    },
    wordStyles: {
      type: 'ARRAY',
      items: { type: 'STRING', enum: VALID_WORD_STYLES },
    },
    segments: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['type', 'wordStartIdx', 'wordEndIdx', 'dropSegment', 'transitionIn', 'customSfxSpec'],
        properties: {
          type: { type: 'STRING', enum: ['a_roll', 'motion_highlight'] },
          wordStartIdx: { type: 'INTEGER' },
          wordEndIdx: { type: 'INTEGER' },
          dropSegment: { type: 'BOOLEAN' },
          zoomFrom: { type: 'NUMBER' },
          zoomTo: { type: 'NUMBER' },
          panXFrom: { type: 'NUMBER' },
          panXTo: { type: 'NUMBER' },
          motionMode: { type: 'STRING', enum: ['fullscreen', 'split_pip', 'overlay'] },
          templateId: { type: 'STRING', enum: VALID_VISUAL_TEMPLATES },
          motionLabel: { type: 'STRING' },
          headline: { type: 'STRING' },
          subline: { type: 'STRING' },
          metricValue: { type: 'STRING' },
          badgeText: { type: 'STRING' },
          motionBrief: { type: 'STRING' },
          imageQuery: { type: 'STRING' },
          secondaryImageQuery: { type: 'STRING' },
          sfxQuery: { type: 'STRING' },
          transitionIn: {
            type: 'STRING',
            enum: VALID_TRANSITIONS,
          },
          customSfxSpec: {
            type: 'OBJECT',
            required: ['kind', 'startFreqHz', 'endFreqHz', 'durationMs'],
            properties: {
              kind: {
                type: 'STRING',
                enum: ['noise_sweep', 'tone_pop', 'chime_chord', 'sub_impact', 'glitch_burst'],
              },
              startFreqHz: { type: 'NUMBER' },
              endFreqHz: { type: 'NUMBER' },
              durationMs: { type: 'NUMBER' },
              resonance: { type: 'NUMBER' },
              subImpact: { type: 'BOOLEAN' },
            },
          },
        },
      },
    },
  },
};

const STAGE2_MOTION_SCHEMA = {
  type: 'OBJECT',
  required: ['scenes'],
  properties: {
    scenes: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['segmentId', 'mode', 'label', 'bgColor', 'html', 'css'],
        properties: {
          segmentId: { type: 'STRING' },
          mode: { type: 'STRING', enum: ['fullscreen', 'split_pip', 'overlay'] },
          label: { type: 'STRING' },
          bgColor: { type: 'STRING' },
          html: { type: 'STRING' },
          css: { type: 'STRING' },
        },
      },
    },
  },
};

function buildStage1AsrPrompt(
  durationSec: number,
  languageId: string,
  customLanguageName: string | undefined,
  captionMode: CaptionMode,
  speechWindows: SpeechWindow[]
): string {
  const lang = resolveLanguagePreset(languageId, customLanguageName);

  const modeInstructions =
    captionMode === 'spoken_romanized'
      ? `TARGET LANGUAGE & MODE: "${lang.label}" (Transcribe & Romanize Spoken Audio)
- Transcribe 100% VERBATIM EVERY SINGLE WORD spoken from start to finish into clean, natural **${lang.label}** in English/Latin letters.
- Style rule: ${lang.promptHint}
- Example: "${lang.exampleRomanized}"`
      : `TARGET LANGUAGE & MODE: "${lang.label}" (Translate & Adapt Speech into ${lang.label})
- Translate/adapt EVERY spoken sentence from 0.00s to ${durationSec.toFixed(2)}s naturally into **${lang.label}** written in English/Latin letters, keeping exact chronological alignment with the voice.
- NEVER drop sentences or slip back into English unless Target Language is English.
- Style rule: ${lang.promptHint}
- Example: "${lang.exampleRomanized}"`;

  const windowList =
    speechWindows.length > 0
      ? `DETECTED VOICE ACTIVITY WINDOWS (physical audio energy — EVERY spoken word happens inside these exact ranges):
${speechWindows.map((w, i) => `Window ${i + 1}: ${w.startSec.toFixed(2)}s - ${w.endSec.toFixed(2)}s`).join('\n')}`
      : `Audio duration: 0.00s - ${durationSec.toFixed(2)}s.`;

  return `You are a precision verbatim audio transcriber & word-level forced aligner.
Listen carefully to the ENTIRE audio track (0.00s to ${durationSec.toFixed(2)}s).

${modeInstructions}

${windowList}

STRICT SYNC, NOISE-FILTER & COMPLETENESS RULES:
1. ENGLISH/LATIN LETTERS ONLY (CRITICAL!): Every single word MUST be written strictly in ASCII English/Latin letters (A-Z, a-z, 0-9, punctuation) — NEVER output native Tamil, Hindi, Malayalam, Arabic, or other non-Latin Unicode characters.
2. TRANSCRIBE FILLERS ACCURATELY SO WE CAN CUT THEM: If the speaker hesitates or says filler sounds ("uh", "uhh", "um", "umm", "ah", "ahh", "hmm", "erm", "haan"), transcribe them as separate filler words with exact timestamps.
3. Capture 100% of spoken words in exact chronological order from Window 1 to the final Window — DO NOT skip real spoken words!
4. Output EXACTLY ONE word per item in "words" (NEVER combine 2+ words in one text item).
5. Anchor every word's startSec and endSec strictly inside the matching physical Voice Activity Window above so captions match voice within +-150ms.
6. Keep word durations realistic (~0.14s to 0.55s depending on word length); NEVER pile multiple words onto identical timestamps or into long silence gaps.`;
}

function normalizeVerbatimWords(
  rawWords: any[],
  durationSec: number,
  speechWindows: SpeechWindow[]
): RawTimedWord[] {
  if (!Array.isArray(rawWords) || rawWords.length === 0) return [];

  const flat: RawTimedWord[] = [];
  for (const item of rawWords) {
    if (!item || typeof item.text !== 'string') continue;
    const cleaned = item.text.trim();
    if (!cleaned) continue;

    let ws = Number(item.startSec);
    let we = Number(item.endSec);
    if (!Number.isFinite(ws)) ws = flat.length > 0 ? flat[flat.length - 1].endSec : 0;
    if (!Number.isFinite(we)) we = ws + 0.24;

    ws = Math.max(0, Math.min(durationSec - 0.06, ws));
    we = Math.max(ws + 0.06, Math.min(durationSec, we));

    const tokens: string[] = cleaned.split(/\s+/).filter(Boolean);
    if (tokens.length <= 1) {
      flat.push({ text: tokens[0] || cleaned, startSec: ws, endSec: we });
    } else {
      const weights = tokens.map((t: string) => Math.max(2, t.length));
      const totalWeight = weights.reduce((a: number, b: number) => a + b, 0);
      let cursor = ws;
      const span = we - ws;
      tokens.forEach((tok: string, idx: number) => {
        const portion = span * (weights[idx] / totalWeight);
        const wEnd = idx === tokens.length - 1 ? we : Math.min(we, cursor + portion);
        flat.push({
          text: tok,
          startSec: cursor,
          endSec: Math.max(cursor + 0.06, wEnd),
        });
        cursor = wEnd;
      });
    }
  }

  for (let i = 0; i < flat.length; i++) {
    const prevEnd = i > 0 ? flat[i - 1].endSec : 0;
    if (flat[i].startSec < prevEnd) {
      const origDur = Math.max(0.07, flat[i].endSec - flat[i].startSec);
      flat[i].startSec = Math.min(durationSec - 0.06, prevEnd);
      flat[i].endSec = Math.min(durationSec, flat[i].startSec + origDur);
    }
    flat[i].startSec = +flat[i].startSec.toFixed(3);
    flat[i].endSec = +Math.max(flat[i].startSec + 0.06, flat[i].endSec).toFixed(3);
  }

  if (speechWindows.length > 0 && flat.length >= 4) {
    let runStart = 0;
    while (runStart < flat.length) {
      let runEnd = runStart;
      while (runEnd < flat.length && flat[runEnd].endSec - flat[runEnd].startSec <= 0.11) {
        runEnd++;
      }
      if (runEnd - runStart >= 4) {
        const burstStart = flat[runStart].startSec;
        const win =
          speechWindows.find((w) => burstStart >= w.startSec - 0.3 && burstStart <= w.endSec + 0.1) ||
          null;
        const hardCap =
          runEnd < flat.length
            ? flat[runEnd].startSec - 0.03
            : win
              ? Math.min(durationSec, win.endSec)
              : durationSec;
        const availSpan = hardCap - burstStart;
        const existingSpan = flat[runEnd - 1].endSec - burstStart;
        if (win && availSpan > existingSpan + 0.35) {
          const weights = flat.slice(runStart, runEnd).map((w) => Math.max(2, w.text.length));
          const sumW = weights.reduce((a, b) => a + b, 0);
          let c = burstStart;
          for (let k = runStart; k < runEnd; k++) {
            const slice = availSpan * (weights[k - runStart] / sumW);
            flat[k].startSec = +c.toFixed(3);
            c = k === runEnd - 1 ? hardCap : Math.min(hardCap, c + slice);
            flat[k].endSec = +Math.max(flat[k].startSec + 0.06, c).toFixed(3);
          }
        }
      }
      runStart = Math.max(runStart + 1, runEnd + 1);
    }
  }

  return flat;
}

function buildStage1DirectorPrompt(
  durationSec: number,
  words: RawTimedWord[],
  style: StyleDNA,
  speechWindows: SpeechWindow[],
  editingStyleId?: string
): string {
  const indexedWords = words
    .map((w, i) => `${i}:${w.text}[${w.startSec.toFixed(2)}-${w.endSec.toFixed(2)}]`)
    .join(' ');

  const cloned = style.referenceClone?.enabled ? style.referenceClone : undefined;
  const allowedList = cloned?.allowedWordStyles?.length ? cloned.allowedWordStyles : VALID_WORD_STYLES;

  const worldStyleCatalog = WORLDWIDE_EDITING_PRESETS.filter((p) => p.id !== 'auto_ai_best')
    .map((p) => `- ${p.id} (${p.name} — ${p.regionTag}): ${p.summary}`)
    .join('\n');

  const styleChoiceInstruction =
    !editingStyleId || editingStyleId === 'auto_ai_best'
      ? `AUTO WORLDWIDE EDITING STYLE SELECTION:
Analyze the topic, mood & pace of the spoken audio and pick the BEST matching "chosenEditingStyleId" from:
${worldStyleCatalog}`
      : `CHOSEN EDITING STYLE: "${editingStyleId}" (${style.presetName} — ${style.referenceSummary}). Set "chosenEditingStyleId": "${editingStyleId}".`;

  const highlightGuidance =
    style.highlightFrequency === 'none'
      ? `VISUAL SEGMENTS: Set ALL segments to type="a_roll" (NO "motion_highlight").`
      : `DYNAMIC AI MOTION GRAPHICS + REAL BLENDED SUBJECT IMAGES:
- Choose **${style.highlightFrequency === 'high' ? '4 to 6' : '3 to 5'}** key moments (1.5s to 2.5s each — NEVER brief <1.3s flashes) across the timeline for type="motion_highlight".
- Prefer "motionMode": "split_pip" when Look 1 / split_pip_bottom is active (keeps speaker visible at bottom), or mix 1-2 bold "fullscreen" reveals cleanly.
- Write vivid motion-graphics art direction in "motionBrief" (charts, kinetic typography, glowing badges, animated SVG icons, photo callout frames).
- STRICT ZERO FAKE METRIC RULE: ONLY include a number in "metricValue" when actually spoken in that clip (NEVER invent fake "10X" or "100%").
- CONTEXTUAL PHOTO RULE ("imageQuery" & optional "secondaryImageQuery"):
  * Fill "imageQuery" (3-5 English words) with specific concrete visual subjects matching WHAT the speaker means in context so the motion card can blend a real photo WITH animated SVG/CSS motion graphics (e.g. "green plant seedling sunlight", "developer macbook dark desk", "startup analytics chart screen").
  * For dual contrasts / before vs after concepts, optionally fill "secondaryImageQuery" too.
  * Leave "imageQuery": "" ONLY when purely abstract/icon motion graphics work better than a photo.`;

  const typographyGuidance = cloned
    ? `STRICT 1:1 CLONE WORD STYLES: Use strictly [${allowedList.join(', ')}].`
    : `RICH MIXED TYPOGRAPHY & SUBTLE TRANSITIONS:
- Across every 10-16 words, AT LEAST 7 to 12 words MUST use varied expressive styles across "bold", "serif_italic", "script", "highlight_box", "lime_sticker", "pink_glow", "underline", "circle_sketch", "gradient_text", "mono_badge", "marker_highlight", "shadow_3d". (Avoid overusing hollow "outline_stroke" on outdoor bright videos.)
- Transitions: Use "none" on normal A-roll cuts! Pick ONLY a subtle "light_sweep" or "whip_zoom" on at most 1 to 2 major topic-shift "motion_highlight" beats — NEVER flash or blink on every cut.`;

  return `You are an elite Reels Editorial Director, Story-First Editor, Motion-Graphics Art Director, and Sound Designer.
Preserve natural storytelling, emotional & cinematic breathing pauses — ONLY remove actual awkward stutters ("uhh/umm/err"), accidental false-starts, or dead gaps longer than 1.2s. If the raw recording already flows well, keep its natural cadence intact!
Build a clean, high-retention edit plan for these ${words.length} verbatim words (raw duration: ${durationSec.toFixed(2)}s).

VERIFIED INDEXED WORDS (index:word[start-end]):
${indexedWords}

SPEECH WINDOWS:
${speechWindows.map((w, i) => `#${i + 1}: ${w.startSec.toFixed(2)}s-${w.endSec.toFixed(2)}s`).join(' | ')}

${styleChoiceInstruction}

${highlightGuidance}

UNIQUE AUDIO DESIGN PER VIDEO:
- Keep spoken voice crystal clear.
- Compose a topic-tailored "customBgmSpec" with specific moodLabel & unique chord/tempo parameters.
- Provide subtle, tasteful "sfxQuery" + soft "customSfxSpec" ONLY on "motion_highlight" entries.

RAW CLEANING & SEGMENT RULES:
1. Only put clear filler/stutter/false-start word indices into "discardWordIndices" and set "dropSegment": true ONLY on actual dead noise or accidental mic-check intro/outro chatter — NEVER delete meaningful storytelling pauses.
2. "segments" MUST cover EVERY word index from 0 to ${words.length - 1} contiguously.
3. "wordStyles" MUST have length ${words.length}.
4. ${typographyGuidance}
5. Alternate subtle A-roll zoomFrom/zoomTo (1.0 -> ${style.zoomIntensity.toFixed(2)}, ${style.zoomIntensity.toFixed(2)} -> 1.01) & panXFrom/panXTo (-8 to 8).`;
}

function enforceReferenceAllowedWordStyles(
  words: CaptionWord[],
  allowed: WordStyle[]
): CaptionWord[] {
  const safeAllowed: WordStyle[] = allowed.length > 0 ? allowed : ['bold', 'highlight_box', 'regular'];
  const baseStyle = safeAllowed.includes('regular')
    ? 'regular'
    : safeAllowed.includes('bold')
      ? 'bold'
      : safeAllowed[0];
  const accents = safeAllowed.filter((s) => s !== baseStyle);
  let accentCursor = 0;

  return words.map((w, idx) => {
    let picked = safeAllowed.includes(w.style) ? w.style : baseStyle;
    if (accents.length > 0 && idx % 4 === 2 && picked === baseStyle && w.text.length >= 4) {
      picked = accents[accentCursor % accents.length];
      accentCursor++;
    }
    return { ...w, style: picked };
  });
}

export function buildContiguousTimelineFromWords(
  rawSegments: any[] | undefined,
  rawWordStyles: any[] | undefined,
  timedWords: RawTimedWord[],
  durationSec: number,
  style: StyleDNA,
  removeSilences: boolean,
  _silences: SilenceGap[],
  _speechWindows: SpeechWindow[],
  rawDiscardIndices: any[] | undefined = []
): {
  segments: TimelineSegment[];
  briefs: Map<string, string>;
  imageQueries: Map<string, string>;
  sfxQueries: Map<string, string>;
  finalDurationSec: number;
} {
  const briefs = new Map<string, string>();
  const imageQueries = new Map<string, string>();
  const sfxQueries = new Map<string, string>();
  const N = timedWords.length;

  if (N === 0) {
    return {
      briefs,
      imageQueries,
      sfxQueries,
      finalDurationSec: durationSec,
      segments: [
        {
          id: makeId(),
          type: 'a_roll',
          startSec: 0,
          endSec: durationSec,
          sourceStartSec: 0,
          sourceEndSec: durationSec,
          zoomFrom: 1.0,
          zoomTo: style.zoomIntensity,
          transitionIn: 'none',
          words: [],
        },
      ],
    };
  }

  const discardSet = new Set<number>(
    Array.isArray(rawDiscardIndices)
      ? rawDiscardIndices.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n >= 0 && n < N)
      : []
  );

  const styledWords: Array<CaptionWord & { _origIdx: number }> = timedWords.map((tw, idx) => {
    const candidate = Array.isArray(rawWordStyles) ? rawWordStyles[idx] : undefined;
    const wStyle: WordStyle = VALID_WORD_STYLES.includes(candidate) ? candidate : 'regular';
    return {
      id: makeId(),
      text: tw.text,
      startSec: tw.startSec,
      endSec: tw.endSec,
      style: wStyle,
      _origIdx: idx,
    };
  });

  const sortedRaw = Array.isArray(rawSegments)
    ? [...rawSegments].sort((a, b) => Number(a.wordStartIdx) - Number(b.wordStartIdx))
    : [];

  interface PlannedSlice {
    startIdx: number;
    endIdx: number;
    raw: any;
  }
  const slices: PlannedSlice[] = [];

  if (sortedRaw.length === 0) {
    let startIdx = 0;
    for (let i = 0; i < N; i++) {
      const span = styledWords[i].endSec - styledWords[startIdx].startSec;
      const pauseAfter = i + 1 < N ? styledWords[i + 1].startSec - styledWords[i].endSec : 0;
      const isLast = i === N - 1;
      if (isLast || (span >= 2.5 && (pauseAfter > 0.25 || /[.!?]$/.test(styledWords[i].text) || span >= 4.2))) {
        slices.push({ startIdx, endIdx: i, raw: { type: 'a_roll', transitionIn: 'none' } });
        startIdx = i + 1;
      }
    }
  } else {
    let cursorIdx = 0;
    for (let i = 0; i < sortedRaw.length && cursorIdx < N; i++) {
      const seg = sortedRaw[i];
      const isLastSeg = i === sortedRaw.length - 1;
      const requestedEnd = Number.isFinite(Number(seg.wordEndIdx))
        ? Math.floor(Number(seg.wordEndIdx))
        : cursorIdx + 7;
      const clampedEnd = isLastSeg ? N - 1 : Math.max(cursorIdx, Math.min(N - 1, requestedEnd));
      slices.push({ startIdx: cursorIdx, endIdx: clampedEnd, raw: seg });
      cursorIdx = clampedEnd + 1;
    }
    if (cursorIdx < N && slices.length > 0) {
      slices[slices.length - 1].endIdx = N - 1;
    }
  }

  const output: Array<TimelineSegment & { _dropSegment?: boolean }> = [];
  let timelineCursor = 0;

  for (let i = 0; i < slices.length; i++) {
    const slice = slices[i];
    const seg = slice.raw;
    const isLast = i === slices.length - 1;
    const segWordsRaw = styledWords.slice(slice.startIdx, slice.endIdx + 1);
    const enrichedWords = style.referenceClone?.enabled
      ? enforceReferenceAllowedWordStyles(segWordsRaw, style.referenceClone.allowedWordStyles)
      : ensureMixedTypography(segWordsRaw, style.id);

    const start = timelineCursor;
    let end: number;
    if (isLast) {
      end = durationSec;
    } else {
      const lastWordEnd = enrichedWords[enrichedWords.length - 1].endSec;
      const nextWordStart = styledWords[slice.endIdx + 1].startSec;
      const midpoint =
        nextWordStart >= lastWordEnd
          ? (lastWordEnd + nextWordStart) / 2
          : Math.min(durationSec - 0.1, lastWordEnd);
      end = +Math.max(start + 0.35, Math.min(durationSec - 0.1, midpoint)).toFixed(3);
    }
    timelineCursor = end;

    const wantsMotion = style.highlightFrequency !== 'none' && seg.type === 'motion_highlight';
    const beatType = wantsMotion ? 'motion_highlight' : 'a_roll';
    const segDur = end - start;

    const chosenTransition: TransitionType =
      wantsMotion &&
      VALID_TRANSITIONS.includes(seg.transitionIn) &&
      seg.transitionIn !== 'none' &&
      seg.transitionIn !== 'flash_cut' &&
      seg.transitionIn !== 'glitch_cut'
        ? seg.transitionIn
        : 'none';

    // Default to cohesive split_pip so storytelling speaker stays anchored without abrupt dark flashes
    const visualMode: 'fullscreen' | 'split_pip' | 'overlay' =
      seg.motionMode === 'fullscreen' && segDur >= 1.45
        ? 'fullscreen'
        : style.layoutMode === 'split_pip_bottom'
          ? 'split_pip'
          : seg.motionMode === 'fullscreen'
            ? 'fullscreen'
            : 'split_pip';

    if (wantsMotion && segDur > MAX_MOTION_DURATION_SEC + 0.25) {
      const maxSplitTime = start + 2.25;
      let splitPos = enrichedWords.findIndex((w, wIdx) => wIdx >= 1 && w.startSec >= maxSplitTime);
      if (splitPos === -1) splitPos = enrichedWords.length;
      const headWords = enrichedWords.slice(0, splitPos);
      const tailWords = enrichedWords.slice(splitPos);

      const headLastEnd = headWords[headWords.length - 1]?.endSec ?? start + 1.8;
      const tailFirstStart = tailWords[0]?.startSec ?? end;
      const splitAt = +Math.max(
        start + 1.2,
        Math.min(end - 0.35, maxSplitTime, (headLastEnd + tailFirstStart) / 2)
      ).toFixed(3);

      const headId = makeId();
      briefs.set(
        headId,
        typeof seg.motionBrief === 'string' && seg.motionBrief.trim()
          ? seg.motionBrief.trim()
          : seg.motionLabel || headWords.map((w) => w.text).join(' ')
      );
      if (typeof seg.imageQuery === 'string' && seg.imageQuery.trim()) {
        imageQueries.set(headId, seg.imageQuery.trim());
      }
      if (typeof seg.sfxQuery === 'string' && seg.sfxQuery.trim()) {
        sfxQueries.set(headId, seg.sfxQuery.trim());
      }

      const pickedTemplate: VisualTemplateId | undefined = VALID_VISUAL_TEMPLATES.includes(
        seg.templateId
      )
        ? seg.templateId
        : undefined;
      const headline =
        (typeof seg.headline === 'string' && seg.headline.trim()) ||
        seg.motionLabel ||
        headWords.slice(0, 4).map((w) => w.text).join(' ') ||
        'Key Highlight';

      output.push({
        id: headId,
        type: beatType,
        startSec: +start.toFixed(3),
        endSec: splitAt,
        sourceStartSec: +start.toFixed(3),
        sourceEndSec: splitAt,
        zoomFrom: 1.0,
        zoomTo: 1.04,
        transitionIn: chosenTransition,
        customSfxSpec: seg.customSfxSpec || undefined,
        words: headWords,
        _dropSegment: Boolean(seg.dropSegment),
        runtimeMotion: {
          mode: visualMode,
          label: seg.motionLabel || headline,
          bgColor: style.cardBgColor || '#EFECE6',
          templateId: pickedTemplate,
          headline,
          subline: typeof seg.subline === 'string' ? seg.subline.trim() : undefined,
          metricValue:
            (typeof seg.metricValue === 'string' && seg.metricValue.trim()) ||
            extractSpokenMetricToken(headWords.map((w) => w.text).join(' ')),
          badgeText: typeof seg.badgeText === 'string' ? seg.badgeText.trim() : undefined,
          mediaQuery: typeof seg.imageQuery === 'string' ? seg.imageQuery.trim() : undefined,
          secondaryMediaQuery:
            typeof seg.secondaryImageQuery === 'string' ? seg.secondaryImageQuery.trim() : undefined,
        },
      });

      output.push({
        id: makeId(),
        type: 'a_roll',
        startSec: splitAt,
        endSec: +end.toFixed(3),
        sourceStartSec: splitAt,
        sourceEndSec: +end.toFixed(3),
        zoomFrom: 1.02,
        zoomTo: style.zoomIntensity,
        panXFrom: -6,
        panXTo: 6,
        transitionIn: 'none',
        words: tailWords,
        _dropSegment: Boolean(seg.dropSegment),
      });
    } else {
      const id = makeId();
      if (wantsMotion) {
        briefs.set(
          id,
          typeof seg.motionBrief === 'string' && seg.motionBrief.trim()
            ? seg.motionBrief.trim()
            : seg.motionLabel || enrichedWords.map((w) => w.text).join(' ')
        );
        if (typeof seg.imageQuery === 'string' && seg.imageQuery.trim()) {
          imageQueries.set(id, seg.imageQuery.trim());
        }
      }
      if (typeof seg.sfxQuery === 'string' && seg.sfxQuery.trim()) {
        sfxQueries.set(id, seg.sfxQuery.trim());
      }
      const pickedTemplate: VisualTemplateId | undefined = VALID_VISUAL_TEMPLATES.includes(
        seg.templateId
      )
        ? seg.templateId
        : undefined;
      const headline =
        (typeof seg.headline === 'string' && seg.headline.trim()) ||
        seg.motionLabel ||
        enrichedWords.slice(0, 4).map((w) => w.text).join(' ') ||
        'Key Highlight';

      output.push({
        id,
        type: beatType,
        startSec: +start.toFixed(3),
        endSec: +end.toFixed(3),
        sourceStartSec: +start.toFixed(3),
        sourceEndSec: +end.toFixed(3),
        zoomFrom:
          typeof seg.zoomFrom === 'number'
            ? seg.zoomFrom
            : i % 2 === 0
              ? 1.0
              : style.zoomIntensity,
        zoomTo:
          typeof seg.zoomTo === 'number'
            ? seg.zoomTo
            : i % 2 === 0
              ? style.zoomIntensity
              : 1.01,
        panXFrom: typeof seg.panXFrom === 'number' ? seg.panXFrom : i % 2 === 0 ? -6 : 6,
        panXTo: typeof seg.panXTo === 'number' ? seg.panXTo : i % 2 === 0 ? 6 : -6,
        transitionIn: chosenTransition,
        customSfxSpec: seg.customSfxSpec || undefined,
        words: enrichedWords,
        _dropSegment: Boolean(seg.dropSegment),
        runtimeMotion: wantsMotion
          ? {
              mode: visualMode,
              label: seg.motionLabel || headline,
              bgColor: style.cardBgColor || '#EFECE6',
              templateId: pickedTemplate,
              headline,
              subline: typeof seg.subline === 'string' ? seg.subline.trim() : undefined,
              metricValue:
                (typeof seg.metricValue === 'string' && seg.metricValue.trim()) ||
                extractSpokenMetricToken(enrichedWords.map((w) => w.text).join(' ')),
              badgeText: typeof seg.badgeText === 'string' ? seg.badgeText.trim() : undefined,
              mediaQuery: typeof seg.imageQuery === 'string' ? seg.imageQuery.trim() : undefined,
              secondaryMediaQuery:
                typeof seg.secondaryImageQuery === 'string'
                  ? seg.secondaryImageQuery.trim()
                  : undefined,
            }
          : undefined,
      });
    }
  }

  if (removeSilences && output.length > 0) {
    let surviving = output.filter((s) => !s._dropSegment && s.words.length > 0);
    if (surviving.length === 0) surviving = output.filter((s) => s.words.length > 0);
    if (surviving.length === 0) surviving = output;

    const FILLER_RE = /^(uh+|um+|ah+|eh+|oh+|hmm+|hm+|erm+|err+|haan+|aaa+|mm+)$/i;
    const snap30 = (sec: number) => Math.round(sec * 30) / 30;
    const tightChunks: TimelineSegment[] = [];

    for (const seg of surviving) {
      const { _dropSegment: _unused, ...cleanSeg } = seg;
      const bareNorm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, '');
      const cleanRawList = cleanSeg.words.filter((w, wi, arr) => {
        const origIdx = (w as any)._origIdx;
        if (typeof origIdx === 'number' && discardSet.has(origIdx)) return false;

        const bare = w.text.replace(/[.,!?'"-]/g, '');
        if (FILLER_RE.test(bare)) {
          const dur = w.endSec - w.startSec;
          const prevGap = wi > 0 ? w.startSec - arr[wi - 1].endSec : 1;
          const nextGap = wi + 1 < arr.length ? arr[wi + 1].startSec - w.endSec : 1;
          if (dur >= 0.14 || prevGap > 0.15 || nextGap > 0.15 || wi === 0 || wi === arr.length - 1) {
            return false;
          }
        }

        const nextWord = arr[wi + 1];
        if (
          nextWord &&
          bareNorm(w.text).length >= 2 &&
          bareNorm(w.text) === bareNorm(nextWord.text) &&
          nextWord.startSec - w.endSec <= 0.55
        ) {
          return false;
        }
        return true;
      });

      if (cleanRawList.length === 0) continue;

      const wordRuns: CaptionWord[][] = [];
      let currentRun: CaptionWord[] = [cleanRawList[0]];
      for (let wi = 1; wi < cleanRawList.length; wi++) {
        const prevW = cleanRawList[wi - 1];
        const currW = cleanRawList[wi];
        // Preserve natural storytelling & dramatic pauses up to 1.15s; only trim awkward >1.15s dead gaps
        if (currW.startSec - prevW.endSec > 1.15) {
          wordRuns.push(currentRun);
          currentRun = [currW];
        } else {
          currentRun.push(currW);
        }
      }
      wordRuns.push(currentRun);

      wordRuns.forEach((runWords, rIdx) => {
        const firstW = runWords[0];
        const lastW = runWords[runWords.length - 1];
        const rawSrcStart = Math.max(cleanSeg.sourceStartSec, firstW.startSec - 0.14);
        const rawSrcEnd = Math.min(cleanSeg.sourceEndSec, lastW.endSec + 0.16);

        const srcStart = +Math.max(0, snap30(rawSrcStart)).toFixed(3);
        const srcEnd = +Math.max(srcStart + 0.3, snap30(rawSrcEnd)).toFixed(3);
        const dur = srcEnd - srcStart;

        if (wordRuns.length > 1 && dur < 0.42 && runWords.length === 1 && firstW.text.length <= 4) {
          return;
        }

        const isFirstChunk = rIdx === 0;
        tightChunks.push({
          ...cleanSeg,
          id: isFirstChunk ? cleanSeg.id : makeId(),
          type: isFirstChunk ? cleanSeg.type : 'a_roll',
          runtimeMotion: isFirstChunk ? cleanSeg.runtimeMotion : undefined,
          transitionIn: isFirstChunk ? cleanSeg.transitionIn : 'none',
          sourceStartSec: srcStart,
          sourceEndSec: srcEnd,
          startSec: srcStart,
          endSec: srcEnd,
          words: runWords.map((w) => ({
            ...w,
            startSec: +Math.max(srcStart, w.startSec).toFixed(3),
            endSec: +Math.min(srcEnd, Math.max(srcStart + 0.06, w.endSec)).toFixed(3),
          })),
        });
      });
    }

    const mergedChunks: TimelineSegment[] = [];
    for (const chunk of tightChunks) {
      const prev = mergedChunks[mergedChunks.length - 1];
      if (
        prev &&
        prev.type === 'a_roll' &&
        chunk.type === 'a_roll' &&
        chunk.sourceStartSec >= prev.sourceEndSec - 0.04 &&
        chunk.sourceStartSec - prev.sourceEndSec <= 0.16
      ) {
        prev.sourceEndSec = chunk.sourceEndSec;
        prev.endSec = chunk.sourceEndSec;
        prev.words = [...prev.words, ...chunk.words];
      } else {
        mergedChunks.push({ ...chunk });
      }
    }

    let motionSeen = 0;
    let transitionsSeen = 0;
    let lastTransitionSec = -10;
    for (let mi = 0; mi < mergedChunks.length; mi++) {
      const c = mergedChunks[mi];
      if (c.type === 'motion_highlight') {
        const segDur = c.sourceEndSec - c.sourceStartSec;
        // Allow up to 6 rich visual beats so Reels look dynamic & media-packed without strobe flashing
        if (segDur < 1.25 || motionSeen >= 6) {
          c.type = 'a_roll';
          c.runtimeMotion = undefined;
          c.transitionIn = 'none';
        } else {
          motionSeen++;
        }
      }
      if (mi === 0 || c.type !== 'motion_highlight') {
        c.transitionIn = 'none';
      } else if (c.transitionIn !== 'none') {
        // Space transitions at least 4.5s apart & cap at 2 per Reel so cuts never strobe/blink
        if (transitionsSeen >= 2 || c.startSec - lastTransitionSec < 4.5) {
          c.transitionIn = 'none';
        } else {
          transitionsSeen++;
          lastTransitionSec = c.startSec;
        }
      } else if (transitionsSeen < 1 && mi > 0 && c.startSec - lastTransitionSec >= 5.0) {
        c.transitionIn = 'light_sweep';
        transitionsSeen++;
        lastTransitionSec = c.startSec;
      }
    }

    if (style.highlightFrequency !== 'none' && mergedChunks.length >= 3) {
      const desired = style.highlightFrequency === 'high' ? 6 : 4;
      const maxFeasible = Math.min(desired, Math.max(1, Math.floor(mergedChunks.length / 2)));
      if (motionSeen < maxFeasible) {
        const needed = maxFeasible - motionSeen;
        const candidates = mergedChunks
          .map((chunk, idx) => ({ chunk, idx, dur: chunk.sourceEndSec - chunk.sourceStartSec }))
          .filter(
            (item) =>
              item.idx > 0 &&
              item.chunk.type === 'a_roll' &&
              item.dur >= 0.85 &&
              item.chunk.words.length >= 2
          );
        const step = Math.max(1, Math.floor(candidates.length / needed));
        for (let k = 0, added = 0; k < candidates.length && added < needed; k += step) {
          const item = candidates[k];
          const prevChunk = mergedChunks[item.idx - 1];
          if (prevChunk?.type === 'motion_highlight' && candidates.length > needed + 1) continue;

          const picked = item.chunk;
          const phrase = picked.words.slice(0, 3).map((w) => w.text).join(' ') || 'Key Insight';
          const mode: 'split_pip' | 'fullscreen' =
            (motionSeen + added) % 2 === 0 || style.layoutMode === 'split_pip_bottom'
              ? 'split_pip'
              : 'fullscreen';
          picked.type = 'motion_highlight';
          picked.runtimeMotion = {
            mode,
            label: phrase,
            bgColor: style.cardBgColor || '#EFECE6',
            templateId: pickDefaultTemplateForStyle(style, motionSeen + added, false, false),
            headline: phrase,
          };
          if (!briefs.has(picked.id)) {
            briefs.set(
              picked.id,
              `Animated vector motion illustration & editorial kinetic card highlighting: "${picked.words.map((w) => w.text).join(' ')}"`
            );
          }
          if (picked.transitionIn === 'none' && transitionsSeen < 2 && picked.startSec - lastTransitionSec >= 4.5) {
            picked.transitionIn = 'light_sweep';
            transitionsSeen++;
            lastTransitionSec = picked.startSec;
          }
          added++;
        }
      }
    }

    let packedCursor = 0;
    const packed: TimelineSegment[] = [];
    for (const chunk of mergedChunks) {
      const srcDur = +(Math.round((chunk.sourceEndSec - chunk.sourceStartSec) * 30) / 30).toFixed(3);
      if (srcDur < 0.26) continue;
      const clampedSrcEnd = +(chunk.sourceStartSec + srcDur).toFixed(3);
      const offset = packedCursor - chunk.sourceStartSec;
      const newStart = +packedCursor.toFixed(3);
      const newEnd = +(packedCursor + srcDur).toFixed(3);

      packed.push({
        ...chunk,
        transitionIn: chunk.transitionIn || 'none',
        sourceEndSec: clampedSrcEnd,
        startSec: newStart,
        endSec: newEnd,
        words: chunk.words.map((w) => ({
          ...w,
          startSec: +Math.max(newStart, +(w.startSec + offset).toFixed(3)).toFixed(3),
          endSec: +Math.min(
            newEnd,
            Math.max(newStart + 0.06, +(w.endSec + offset).toFixed(3))
          ).toFixed(3),
        })),
      });
      packedCursor = newEnd;
    }

    if (packed.length > 0) {
      const finalDurationSec = packed[packed.length - 1].endSec;
      return { segments: packed, briefs, imageQueries, sfxQueries, finalDurationSec };
    }
  }

  const cleanOutput: TimelineSegment[] = output.map(({ _dropSegment: _unused, ...rest }) => rest);
  const finalDurationSec = cleanOutput[cleanOutput.length - 1]?.endSec || durationSec;
  return { segments: cleanOutput, briefs, imageQueries, sfxQueries, finalDurationSec };
}

/**
 * Generates bespoke AI animated SVG + CSS @keyframes motion graphics (blended seamlessly with
 * fetched single/dual subject photos using __PHOTO_k__ placeholders so base64 payloads never bloat prompts).
 */
export async function generateRuntimeMotionScenesCore(
  apiKey: string,
  segments: TimelineSegment[],
  briefs: Map<string, string>,
  style: StyleDNA,
  imageQueries: Map<string, string> = new Map(),
  photoResolver?: (query: string) => Promise<{ url: string; query: string } | null>
): Promise<void> {
  const motionSegs = segments.filter((s) => s.type === 'motion_highlight');
  if (motionSegs.length === 0) return;

  const photoJobs: BatchPhotoQueryItem[] = [];
  for (let i = 0; i < Math.min(motionSegs.length, 6); i++) {
    const seg = motionSegs[i];
    const rm = seg.runtimeMotion;
    if (rm?.imageUrl) continue;
    const primaryQ = (imageQueries.get(seg.id) || rm?.mediaQuery || '').trim();
    const spokenContext = seg.words.map((w) => w.text).join(' ').trim();
    const query =
      primaryQ || (spokenContext.length >= 6 ? spokenContext.split(/\s+/).slice(0, 5).join(' ') : '');
    if (!query) continue;

    photoJobs.push({
      key: seg.id,
      query,
      spokenContext: spokenContext || rm?.headline || rm?.label || query,
      wantDual: Boolean(rm?.secondaryMediaQuery),
      secondaryQuery: rm?.secondaryMediaQuery,
    });
  }

  const batchPhotos = photoResolver
    ? new Map(
        await Promise.all(
          photoJobs.map(async (job) => {
            const p = await photoResolver(job.query).catch(() => null);
            const s =
              job.wantDual && job.secondaryQuery
                ? await photoResolver(job.secondaryQuery).catch(() => null)
                : null;
            return [
              job.key,
              {
                primary: p ? { dataUrl: p.url, query: p.query, mimeType: 'image/jpeg' } : null,
                secondary: s ? { dataUrl: s.url, query: s.query, mimeType: 'image/jpeg' } : null,
              },
            ] as const;
          })
        )
      )
    : await fetchBatchPhotosWithVision(photoJobs);

  const placeholderToUrl = new Map<string, string>();
  const segIdxToPrimaryToken = new Map<number, string>();
  const segIdxToSecondaryToken = new Map<number, string>();
  const segIdxToPrimaryUrl = new Map<number, string>();
  const segIdxToSecondaryUrl = new Map<number, string>();

  const sceneRequests = motionSegs.slice(0, 6).map((seg, idx) => {
    const rm = seg.runtimeMotion;
    const fetched = batchPhotos.get(seg.id);
    const primaryUrl = rm?.imageUrl || fetched?.primary?.dataUrl || null;
    const secondaryUrl = rm?.secondaryImageUrl || fetched?.secondary?.dataUrl || null;

    let photoPlaceholder: string | null = null;
    let secondaryPhotoPlaceholder: string | null = null;
    if (primaryUrl) {
      photoPlaceholder = `__PHOTO_${idx}__`;
      placeholderToUrl.set(photoPlaceholder, primaryUrl);
      segIdxToPrimaryToken.set(idx, photoPlaceholder);
      segIdxToPrimaryUrl.set(idx, primaryUrl);
    }
    if (secondaryUrl) {
      secondaryPhotoPlaceholder = `__PHOTO_${idx}_B__`;
      placeholderToUrl.set(secondaryPhotoPlaceholder, secondaryUrl);
      segIdxToSecondaryToken.set(idx, secondaryPhotoPlaceholder);
      segIdxToSecondaryUrl.set(idx, secondaryUrl);
    }

    const spokenText = seg.words.map((w) => w.text).join(' ').trim();
    const spokenMetric =
      (rm?.metricValue && rm.metricValue.trim()) || extractSpokenMetricToken(spokenText);

    return {
      segmentId: seg.id,
      durationSec: +(seg.endSec - seg.startSec).toFixed(2),
      mode: rm?.mode || (style.layoutMode === 'fullscreen_aroll' ? 'fullscreen' : 'split_pip'),
      label: rm?.label || rm?.headline || 'Highlight',
      spokenText,
      spokenMetric: spokenMetric || null,
      brief:
        briefs.get(seg.id) ||
        rm?.label ||
        'Animated editorial vector motion illustration with optional subject photo',
      photoPlaceholder,
      secondaryPhotoPlaceholder,
      photoSubject: fetched?.primary?.query || rm?.mediaQuery || null,
    };
  });

  if (apiKey) {
    const motionModel = process.env.GEMINI_MOTION_MODEL || 'gemini-4-hydrogen';
    const cardPalette = style.cardBgColor || '#17143A';
    const isLightPalette = /^#(?:F|E|D)[0-9A-F]{5}$/i.test(cardPalette.trim());

    try {
      const prompt = `You are an elite Apple Keynote / Kurzgesagt / Linear Motion Graphics & Vector Illustration Director.
Design crisp, studio-quality animated HTML + CSS @keyframes + inline SVG motion graphics scenes for these ${sceneRequests.length} vertical (1080x1920) Reel beats.

PALETTE & FONTS:
- Card Background: ${cardPalette} (${isLightPalette ? 'warm editorial light card; use dark #17143A typography & borders' : 'deep studio card; use crisp #FFFFFF typography & glowing accents'})
- Primary Accent: ${style.primaryAccent || '#5546FF'}
- Secondary Neon Accent: ${style.secondaryAccent || '#BFFF0A'} (also #FF7BCA, #7FE3FF)
- Fonts: 'Syne', 'Montserrat', 'Playfair Display', 'Space Grotesk', 'JetBrains Mono', 'Inter'

SCENES TO ILLUSTRATE (ALL IN ONE RESPONSE):
${JSON.stringify(sceneRequests)}

RULES:
1. BLENDING PHOTOS WITH MOTION GRAPHICS:
   - When \`photoPlaceholder\` is non-null (e.g. "__PHOTO_0__"): MUST include \`<img class="hero-img" src="__PHOTO_0__" alt="" />\` (EXACT token!) inside a stylish animated frame/card combined with animated inline <svg> accents (orbiting rings, arrow pointers, highlight sparks, bars) and kinetic label badge!
   - If \`secondaryPhotoPlaceholder\` is also non-null (e.g. "__PHOTO_0_B__"), showcase BOTH images in an animated split/comparison motion card with dynamic badges!
2. PURE VECTOR MOTION GRAPHICS WHEN NO PHOTO:
   - When \`photoPlaceholder\` is null, craft a crisp compact inline \`<svg width="480" height="285" viewBox="0 0 480 285">\` (8-12 clean shapes/charts/gradients/paths) + kinetic headline card.
3. ZERO FAKE METRICS: NEVER invent fake "10X" or "100%" numbers. Only show a number if \`spokenMetric\` is non-null!
4. Keep each scene's html + css self-contained and clean (< 1700 chars per scene). Valid HTML elements only, zero <script>, zero @import, zero external https:// URLs.
5. CSS @KEYFRAMES: Use \`transform-box: fill-box; transform-origin: center;\`. Every beat MUST include smooth CSS entrance + continuous subtle @keyframes motion.
6. LAYOUT:
   - "split_pip": artwork fits cleanly inside upper 52% of 1080x1920.
   - "fullscreen": keep hero visual & callouts balanced cleanly in upper 66% so bottom captions remain crisp.
   - "overlay": compact floating top badge.`;

      const json = await callGeminiWithRetry(
        apiKey,
        motionModel,
        {
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.45,
            maxOutputTokens: 8192,
            responseMimeType: 'application/json',
            responseSchema: STAGE2_MOTION_SCHEMA,
            thinkingConfig: { thinkingLevel: 'low' },
          },
        },
        [motionModel, 'gemini-3.8-flash', 'gemini-3.5-flash-lite'],
        45000
      );

      const txt = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (txt) {
        const parsed = parseGeminiJson(txt);
        if (Array.isArray(parsed.scenes)) {
          for (let sIdx = 0; sIdx < parsed.scenes.length; sIdx++) {
            const sc = parsed.scenes[sIdx];
            const targetIdx = motionSegs.findIndex((m) => m.id === sc.segmentId);
            const target = targetIdx >= 0 ? motionSegs[targetIdx] : undefined;
            if (target && sc.html && sc.css) {
              let finalHtml = String(sc.html);
              let finalCss = String(sc.css);

              for (const [token, realUrl] of placeholderToUrl.entries()) {
                if (finalHtml.includes(token)) {
                  finalHtml = finalHtml.split(token).join(realUrl);
                }
              }

              const primaryUrl = segIdxToPrimaryUrl.get(targetIdx);
              const secondaryUrl = segIdxToSecondaryUrl.get(targetIdx);
              if (primaryUrl && !finalHtml.includes(primaryUrl)) {
                finalHtml = `<div style="display:flex;flex-direction:column;align-items:center;gap:18px;"><img class="hero-img" src="${primaryUrl}" alt="" style="width:480px;height:320px;object-fit:cover;border-radius:28px;border:4px solid ${style.secondaryAccent || '#BFFF0A'};" />${finalHtml}</div>`;
              }
              if (secondaryUrl && !finalHtml.includes(secondaryUrl)) {
                finalHtml = `<div style="display:flex;align-items:center;justify-content:center;gap:18px;flex-wrap:wrap;">${finalHtml}<img class="hero-img" src="${secondaryUrl}" alt="" style="width:320px;height:240px;object-fit:cover;border-radius:24px;border:4px solid ${style.primaryAccent || '#5546FF'};" /></div>`;
              }

              if (!/@keyframes\s+/i.test(finalCss)) {
                finalCss += `\n@keyframes cgPop{0%{opacity:0;transform:scale(0.9) translateY(18px)}100%{opacity:1;transform:scale(1) translateY(0)}}\n@keyframes cgFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}\nsvg,.hero-img{transform-box:fill-box;transform-origin:center;animation:cgPop 0.5s ease-out both, cgFloat 3s 0.5s ease-in-out infinite}`;
              }

              target.runtimeMotion = {
                mode: ['fullscreen', 'split_pip', 'overlay'].includes(sc.mode)
                  ? sc.mode
                  : target.runtimeMotion?.mode || 'split_pip',
                label: sc.label || target.runtimeMotion?.label || 'Highlight',
                headline: target.runtimeMotion?.headline || sc.label || 'Highlight',
                mediaQuery: target.runtimeMotion?.mediaQuery,
                secondaryMediaQuery: target.runtimeMotion?.secondaryMediaQuery,
                imageUrl: primaryUrl || target.runtimeMotion?.imageUrl,
                secondaryImageUrl: secondaryUrl || target.runtimeMotion?.secondaryImageUrl,
                bgColor: sc.bgColor || cardPalette,
                html: finalHtml,
                css: finalCss,
              };
            }
          }
        }
      }
    } catch (err) {
      console.warn(
        'Stage 2 AI motion graphics fell back cleanly to styled vector/photo engine:',
        err instanceof Error ? err.message : err
      );
    }
  }

  for (let i = 0; i < motionSegs.length; i++) {
    const seg = motionSegs[i];
    if (!seg.runtimeMotion?.html || !seg.runtimeMotion?.css) {
      const fetched = batchPhotos.get(seg.id);
      const primaryUrl = seg.runtimeMotion?.imageUrl || fetched?.primary?.dataUrl || null;
      const secondaryUrl = seg.runtimeMotion?.secondaryImageUrl || fetched?.secondary?.dataUrl || null;
      const spokenFull = seg.words.map((w) => w.text).join(' ');
      seg.runtimeMotion = buildStyledVectorFallback({
        label:
          seg.runtimeMotion?.label ||
          seg.runtimeMotion?.headline ||
          seg.words.slice(0, 3).map((w) => w.text).join(' ') ||
          'Key Insight',
        spokenText: spokenFull,
        mode:
          seg.runtimeMotion?.mode ||
          (style.layoutMode === 'fullscreen_aroll' ? 'fullscreen' : 'split_pip'),
        style,
        variantSeed: i,
        photoDataUrl: primaryUrl,
        secondaryPhotoDataUrl: secondaryUrl,
        metricValue: seg.runtimeMotion?.metricValue || extractSpokenMetricToken(spokenFull),
      });
    }
  }
}

/**
 * Serverless Stage 1: Verbatim Audio ASR + Editorial Tight-Cut Timeline + Sound Recipe
 * (Fast <8s response on Vercel Serverless; returns project + motion slots for Stage 2 `/api/motion`).
 */
export async function generateCaptionsTimelineFromAudio(
  input: ServerlessCaptionsInput
): Promise<{
  project: ReelProject;
  motionBriefs: Record<string, string>;
  motionImageQueries: Record<string, string>;
  sfxQueries: Record<string, string>;
}> {
  const apiKey = process.env.GEMINI_API_KEY;
  const stage1Model = process.env.GEMINI_MODEL || 'gemini-3.8-flash';
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is missing in server environment variables');
  }

  const projectId = input.projectId || makeId();
  const asrPrompt = buildStage1AsrPrompt(
    input.durationSec,
    input.languageId,
    input.customLanguageName,
    input.captionMode,
    input.speechWindows
  );

  const asrJson = await callGeminiWithRetry(apiKey, stage1Model, {
    contents: [
      {
        parts: [
          {
            inlineData: {
              mimeType: input.mimeType || 'audio/wav',
              data: input.audioBase64,
            },
          },
          { text: asrPrompt },
        ],
      },
    ],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: STAGE1A_ASR_SCHEMA,
      thinkingConfig: { thinkingLevel: 'medium' },
    },
  });

  const asrText = asrJson?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!asrText) {
    throw new Error('Gemini ASR returned empty transcript');
  }

  const asrParsed = parseGeminiJson(asrText);
  const verbatimWords = normalizeVerbatimWords(
    asrParsed.words,
    input.durationSec,
    input.speechWindows
  );

  let directorParsed: any = {};
  if (verbatimWords.length > 0) {
    try {
      const directorPrompt = buildStage1DirectorPrompt(
        input.durationSec,
        verbatimWords,
        input.style,
        input.speechWindows,
        input.editingStyleId
      );
      const directorJson = await callGeminiWithRetry(apiKey, stage1Model, {
        contents: [{ parts: [{ text: directorPrompt }] }],
        generationConfig: {
          temperature: 0.3,
          responseMimeType: 'application/json',
          responseSchema: STAGE1B_DIRECTOR_SCHEMA,
          thinkingConfig: { thinkingLevel: 'low' },
        },
      });
      const directorText = directorJson?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (directorText) {
        directorParsed = parseGeminiJson(directorText);
      }
    } catch (err) {
      console.warn(
        'Stage 1B Director fell back cleanly:',
        err instanceof Error ? err.message : err
      );
    }
  }

  let resolvedStyle: StyleDNA = { ...DEFAULT_STYLE_DNA, ...input.style };
  const chosenPreset =
    WORLDWIDE_EDITING_PRESETS.find((p) => p.id === directorParsed.chosenEditingStyleId) ||
    WORLDWIDE_EDITING_PRESETS.find((p) => p.id === input.editingStyleId);
  if (chosenPreset && (!input.editingStyleId || input.editingStyleId === 'auto_ai_best')) {
    resolvedStyle = {
      ...resolvedStyle,
      ...chosenPreset.stylePatch,
      bgmEnabled: input.style.bgmEnabled ?? true,
      sfxEnabled: input.style.sfxEnabled ?? true,
    };
  }

  const { segments, briefs, imageQueries, sfxQueries, finalDurationSec } =
    buildContiguousTimelineFromWords(
      directorParsed.segments,
      directorParsed.wordStyles,
      verbatimWords,
      input.durationSec,
      resolvedStyle,
      input.removeSilences,
      input.silences,
      input.speechWindows,
      directorParsed.discardWordIndices
    );

  const fallbackChords = [
    [57, 60, 64, 67],
    [53, 57, 60, 64],
    [60, 64, 67, 71],
    [55, 59, 62, 65],
  ];
  const customBgmSpec: CustomBgmSpec =
    directorParsed.customBgmSpec && Array.isArray(directorParsed.customBgmSpec.chords)
      ? (directorParsed.customBgmSpec as CustomBgmSpec)
      : {
          moodLabel: `${resolvedStyle.presetName || 'modern'} upbeat electronic beat`,
          bpm: 108,
          instrument: 'warm_rhodes',
          drumStyle: 'soft_lofi',
          brightness: 0.55,
          chords: fallbackChords,
          arpOffsets: [0, 7, 12, 7],
        };

  const project: ReelProject = {
    id: projectId,
    title: directorParsed.title || input.title || 'ZingAI Reel',
    videoUrl: '',
    sourceVideoPath: '',
    fps: 30,
    width: 1080,
    height: 1920,
    durationSec: finalDurationSec,
    sourceDurationSec: input.durationSec,
    languageId: input.languageId,
    customLanguageName: input.customLanguageName,
    captionMode: input.captionMode,
    editingStyleId: chosenPreset?.id || input.editingStyleId || 'auto_ai_best',
    style: resolvedStyle,
    rawMaterialsPlan:
      typeof directorParsed.rawMaterialsPlan === 'string'
        ? directorParsed.rawMaterialsPlan
        : undefined,
    customBgmSpec,
    segments,
  };

  return {
    project,
    motionBriefs: Object.fromEntries(briefs.entries()),
    motionImageQueries: Object.fromEntries(imageQueries.entries()),
    sfxQueries: Object.fromEntries(sfxQueries.entries()),
  };
}
