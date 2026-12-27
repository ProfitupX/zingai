import crypto from 'node:crypto';
import {
  buildStyledVectorFallback,
  extractSpokenMetricToken,
} from '../src/lib/motionFallback.js';
import { ensureMixedTypography } from '../src/types/captionTemplates.js';
import { resolveLanguagePreset } from '../src/types/languages.js';
import {
  AiMotionScene,
  CaptionMode,
  CaptionWord,
  CustomBgmSpec,
  DEFAULT_STYLE_DNA,
  ReelProject,
  RuntimeTransitionSpec,
  StyleDNA,
  TimelineSegment,
  TransitionType,
  WordStyle,
} from '../src/types/timeline.js';
import {
  callGeminiWithFallback,
  parseGeminiJson,
} from './geminiConfig.js';
import {
  fetchPixabayInlineDataUrl,
  parseTypedMediaQuery,
  PixabayImageType,
  resolvePixabayVideoAsset,
} from './pixabayMedia.js';

export { parseGeminiJson };

export async function callGeminiWithRetry(
  apiKey: string,
  primaryModel: string,
  bodyObj: any,
  _fallbackChain?: string[],
  timeoutMs = 24000
): Promise<any> {
  return callGeminiWithFallback(apiKey, bodyObj, timeoutMs, primaryModel);
}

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

const VALID_TRANSITIONS: TransitionType[] = [
  'none',
  'light_sweep',
  'whip_zoom',
  'flash_cut',
  'accent_wipe',
  'slide_up_card',
  'zoom_burst',
  'glitch_cut',
  'whip_pan_blur',
  'iris_wipe',
  'film_burn_sweep',
  'chromatic_shift',
  'shutter_blink',
];

const MAX_MOTION_DURATION_SEC = 2.6;

function makeId(): string {
  return crypto.randomUUID();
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
    'discardWordIndices',
    'customBgmSpec',
    'wordStyles',
    'segments',
  ],
  properties: {
    title: { type: 'STRING' },
    rawMaterialsPlan: { type: 'STRING' },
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
        required: ['type', 'wordStartIdx', 'wordEndIdx', 'dropSegment', 'transitionIn'],
        properties: {
          type: { type: 'STRING', enum: ['a_roll', 'motion_highlight'] },
          wordStartIdx: { type: 'INTEGER' },
          wordEndIdx: { type: 'INTEGER' },
          dropSegment: { type: 'BOOLEAN' },
          zoomFrom: { type: 'NUMBER' },
          zoomTo: { type: 'NUMBER' },
          panXFrom: { type: 'NUMBER' },
          panXTo: { type: 'NUMBER' },
          panYFrom: { type: 'NUMBER' },
          panYTo: { type: 'NUMBER' },
          rotateDegFrom: { type: 'NUMBER' },
          rotateDegTo: { type: 'NUMBER' },
          motionMode: { type: 'STRING', enum: ['fullscreen', 'split_pip', 'overlay'] },
          assetType: {
            type: 'STRING',
            enum: ['ai_motion', 'pixabay_photo', 'pixabay_illustration', 'pixabay_vector', 'pixabay_video'],
          },
          motionLabel: { type: 'STRING' },
          headline: { type: 'STRING' },
          subline: { type: 'STRING' },
          metricValue: { type: 'STRING' },
          badgeText: { type: 'STRING' },
          motionBrief: { type: 'STRING' },
          imageQuery: { type: 'STRING' },
          videoQuery: { type: 'STRING' },
          sfxQuery: { type: 'STRING' },
          transitionIn: {
            type: 'STRING',
            enum: VALID_TRANSITIONS,
          },
          runtimeTransition: {
            type: 'OBJECT',
            properties: {
              kind: { type: 'STRING', enum: VALID_TRANSITIONS },
              durationFrames: { type: 'INTEGER' },
              direction: { type: 'STRING', enum: ['left', 'right', 'up', 'down', 'in', 'out'] },
              primaryColor: { type: 'STRING' },
              secondaryColor: { type: 'STRING' },
              intensity: { type: 'NUMBER' },
              blurPx: { type: 'NUMBER' },
              chromaticOffsetPx: { type: 'NUMBER' },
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
        required: [
          'segmentId',
          'mode',
          'label',
          'bgStyle',
          'bgColor',
          'accentColor',
          'secondaryAccent',
          'entrance',
          'headline',
          'headlineStyle',
          'photoLayout',
          'vectors',
        ],
        properties: {
          segmentId: { type: 'STRING' },
          mode: { type: 'STRING', enum: ['fullscreen', 'split_pip', 'overlay'] },
          label: { type: 'STRING' },
          bgStyle: {
            type: 'STRING',
            enum: ['solid', 'editorial_grid', 'radial_glow', 'gradient_mesh'],
          },
          bgColor: { type: 'STRING' },
          accentColor: { type: 'STRING' },
          secondaryAccent: { type: 'STRING' },
          entrance: {
            type: 'STRING',
            enum: ['pop_spring', 'slide_up', 'zoom_reveal', 'draw_in'],
          },
          headline: { type: 'STRING' },
          headlineStyle: {
            type: 'STRING',
            enum: ['sans_bold', 'serif_italic', 'red_marker', 'pill_badge'],
          },
          subline: { type: 'STRING' },
          kickerBadge: { type: 'STRING' },
          photoLayout: {
            type: 'STRING',
            enum: ['floating_card', 'tilted_badge', 'framed_hero', 'none'],
          },
          vectors: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              required: ['kind', 'slot', 'anim'],
              properties: {
                kind: {
                  type: 'STRING',
                  enum: [
                    'svg_path',
                    'chart_bars',
                    'trend_line',
                    'progress_ring',
                    'orbit_ring',
                    'arrow_pointer',
                    'checklist_pills',
                  ],
                },
                slot: {
                  type: 'STRING',
                  enum: [
                    'center_hero',
                    'top_left_accent',
                    'top_right_accent',
                    'left_wing',
                    'right_wing',
                  ],
                },
                pathD: { type: 'STRING' },
                fillColor: { type: 'STRING' },
                strokeColor: { type: 'STRING' },
                strokeWidth: { type: 'NUMBER' },
                anim: {
                  type: 'STRING',
                  enum: ['draw_stroke', 'float_y', 'pulse_scale', 'spin_slow', 'grow_up', 'pop_in'],
                },
                delayMs: { type: 'INTEGER' },
                ringPct: { type: 'NUMBER' },
                centerLabel: { type: 'STRING' },
                items: { type: 'ARRAY', items: { type: 'STRING' } },
                bars: {
                  type: 'ARRAY',
                  items: {
                    type: 'OBJECT',
                    required: ['label', 'pct'],
                    properties: {
                      label: { type: 'STRING' },
                      pct: { type: 'NUMBER' },
                    },
                  },
                },
              },
            },
          },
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

STRICT SYNC, NOISE-FILTER & ANTI-LAG TIMING RULES:
1. ENGLISH/LATIN LETTERS ONLY (CRITICAL!): Every single word MUST be written strictly in ASCII English/Latin letters (A-Z, a-z, 0-9, punctuation) — NEVER output native Tamil, Hindi, Malayalam, Arabic, or other non-Latin Unicode characters.
2. TRANSCRIBE FILLERS ACCURATELY SO WE CAN CUT THEM: If the speaker hesitates or says filler sounds ("uh", "uhh", "um", "umm", "ah", "ahh", "hmm", "erm", "haan"), transcribe them as separate filler words with exact timestamps.
3. Capture 100% of spoken words in exact chronological order from Window 1 to the final Window — DO NOT skip fast spoken words!
4. Output EXACTLY ONE word per item in "words" (NEVER combine 2+ words in one text item).
5. ANTI-LAG FAST SPEECH ANCHORING: Trigger each word's startSec at the VERY FIRST syllable/consonant onset (NEVER late or padded!). When speaking rapidly (4-8 words/sec), assign crisp 0.09s-0.19s durations tightly aligned inside the exact Voice Activity Window.
6. NEVER pile multiple words onto identical timestamps or into long silence gaps.`;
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
    if (!Number.isFinite(we)) we = ws + 0.2;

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

  // Zero-drift overlap resolution: pull previous word's end slightly back instead of pushing
  // subsequent fast-spoken words cumulatively forward into latency!
  for (let i = 1; i < flat.length; i++) {
    const prev = flat[i - 1];
    const curr = flat[i];
    if (curr.startSec < prev.endSec) {
      const midpoint = (prev.startSec + curr.endSec) / 2;
      const split = Math.max(
        prev.startSec + 0.055,
        Math.min(prev.endSec, Math.max(curr.startSec, Math.min(curr.endSec - 0.06, midpoint)))
      );
      prev.endSec = +split.toFixed(3);
      curr.startSec = +Math.max(prev.endSec, curr.startSec).toFixed(3);
      curr.endSec = +Math.max(curr.startSec + 0.06, curr.endSec).toFixed(3);
    }
  }

  for (let i = 0; i < flat.length; i++) {
    // Subtle 40ms visual perceptual lead bounded by previous word end so words feel locked on beat
    const minBound = i > 0 ? flat[i - 1].endSec : 0;
    const ledStart = Math.max(minBound, flat[i].startSec - 0.04);
    flat[i].startSec = +Math.min(durationSec - 0.06, ledStart).toFixed(3);
    flat[i].endSec = +Math.min(
      durationSec,
      Math.max(flat[i].startSec + 0.06, flat[i].endSec - 0.02)
    ).toFixed(3);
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
  speechWindows: SpeechWindow[]
): string {
  const indexedWords = words
    .map((w, i) => `${i}:${w.text}[${w.startSec.toFixed(2)}-${w.endSec.toFixed(2)}]`)
    .join(' ');

  const allowedList = style.referenceClone?.allowedWordStyles?.length
    ? style.referenceClone.allowedWordStyles
    : VALID_WORD_STYLES;
  const anglesHint = (style.cameraAnglesProfile || ['punch_center', 'pull_wide', 'pan_left_drift', 'pan_right_drift']).join(', ');
  const refTrans = style.runtimeTransitionRecipe;
  const visualMix = style.referenceVisualMix || 'balanced_mix';

  const highlightGuidance =
    style.highlightFrequency === 'none'
      ? `VISUAL SEGMENTS: Reference uses clean A-roll focus -> set ALL segments to type="a_roll".`
      : `100% REAL AI RUNTIME EDITING MATCHING REFERENCE VISUAL MIX ("${visualMix}") — ZERO TEMPLATES:
- Pick **${style.highlightFrequency === 'high' ? '4 to 6' : '3 to 5'}** high-impact beats (1.5s to 2.5s each) for type="motion_highlight".
- Framing follows Reference layout ("${style.layoutMode}"): ${style.layoutMode === 'fullscreen_aroll' ? 'prefer "overlay" or full-bleed "fullscreen" cutaways' : 'prefer "split_pip" keeping speaker framed cleanly below, plus 1-2 dramatic "fullscreen" cutaways'}.
- Per "motion_highlight" beat, pick the most fitting "assetType" with STRICT PER-BEAT VISUAL DIVERSITY (NEVER reuse the same query/concept twice in one video — e.g., if speech mentions "gold", beat 1 = "pixabay_illustration" "3d shiny gold bars wealth", beat 2 = "pixabay_vector" "finance coin profit arrow", beat 3 = "pixabay_photo" "gold jewelry craft", beat 4 = "pixabay_video" "golden shimmer lights"):
  * "pixabay_illustration" + 3D/stylized concept keywords in "imageQuery" (PREFER mixing "3d ..." styles like "3d rocket growth", "3d gold coins wealth", "3d glowing brain").
  * "pixabay_vector" + clean minimal graphic keywords in "imageQuery" for crisp transparent PNG vectors/icons (e.g. "bar chart growth arrow", "target goal check", "analytics shield").
  * "pixabay_photo" + specific real-world scene keywords in "imageQuery" (e.g. "coffee workspace notebook", "city night neon lights").
  * "pixabay_video" + clean motion nouns in "videoQuery" (1-2 beats) when moving B-roll fits best (e.g. "ocean waves aerial", "city timelapse lights", "typing developer screen").
  * "ai_motion" (no photo/video query) when pure bespoke animated AI vector charts, progress rings, or typographic graphics fit sharply!
- STRICT ZERO FAKE METRICS: Only set "metricValue" when a number is spoken aloud in that sentence.`;

  const transitionGuidance = `RUNTIME TRANSITIONS, EFFECTS & CAMERA ANGLES (CREATE ON THE SPOT MATCHING REFERENCE):
- Reference Transition DNA: kind="${refTrans?.kind || style.preferredTransition}", colors=${style.primaryAccent} / ${style.secondaryAccent}, direction=${refTrans?.direction || 'right'}, blur=${refTrans?.blurPx ?? 12}, chromatic=${refTrans?.chromaticOffsetPx ?? 8}.
- Reference Camera Angles Profile: [${anglesHint}] with avgShotLength=${style.avgShotLengthSec.toFixed(1)}s and zoom=${style.zoomIntensity.toFixed(2)}.
- On normal A-roll cuts: vary camera framing actively using zoomFrom/zoomTo (1.00..${Math.min(1.16, style.zoomIntensity + 0.04).toFixed(2)}), panXFrom/panXTo (-16..+16), panYFrom/panYTo (-10..+10), and subtle camera angle rotateDegFrom/rotateDegTo (-1.5..+1.5 degrees) matching [${anglesHint}].
- ANTI-LOOP TRANSITION SPACING: Use transitions ONLY on 2 to 3 major topic shifts spaced at least 3.6 seconds apart (default "transitionIn": "none" on most cuts!). Never loop the exact same transition back-to-back; keep "durationFrames" crisp at 5 to 7 frames and subtle "intensity" 0.38 to 0.58.`;

  return `You are an elite AI Reels Director, Motion-Graphics Designer, and Cinematographer.
Edit this ${durationSec.toFixed(2)}s raw video to match the extracted Reference Video DNA 1:1 — ZERO templates!
Preserve natural storytelling pauses up to 1.15s; remove only stutters ("uhh/umm/err"), repeated false-starts, and >1.2s dead silences.

EXTRACTED REFERENCE VIDEO DNA:
- Name: "${style.presetName}" (${style.referenceSummary})
- Allowed Word Styles: [${allowedList.join(', ')}]
- Colors: bg=${style.cardBgColor}, primaryAccent=${style.primaryAccent}, secondaryAccent=${style.secondaryAccent}, colorGrade=${style.runtimeEffectRecipe?.colorGrade || 'neutral'}
- BGM Mood Hint: "${style.bgmMoodHint || 'modern instrumental'}" | SFX Hint: "${style.sfxMoodHint || 'whoosh ui pop'}"

VERIFIED INDEXED WORDS:
${indexedWords}

SPEECH WINDOWS:
${speechWindows.map((w, i) => `#${i + 1}: ${w.startSec.toFixed(2)}s-${w.endSec.toFixed(2)}s`).join(' | ')}

${highlightGuidance}

${transitionGuidance}

OPEN-SOURCE AUDIO PER BEAT:
- Tailor "customBgmSpec.moodLabel" to blend spoken vibe + reference mood ("${style.bgmMoodHint || 'modern creator beat'}") for Open-Source BGM matching.
- On motion/transition beats, provide a clean 2-3 word Open-Source "sfxQuery" (e.g., "fast whoosh transition", "ui pop click", "sparkle chime", "punch impact", "cash kaching").

MANDATORY RULES:
1. "segments" MUST cover EVERY word index from 0 to ${words.length - 1} contiguously.
2. "wordStyles" MUST have length ${words.length}, using mixed styles from [${allowedList.join(', ')}].
3. Only put genuine stutters/dead gaps into "discardWordIndices" / "dropSegment": true.`;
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

function buildRuntimeTransitionForSegment(
  seg: any,
  style: StyleDNA,
  fallbackAllowed: boolean
): { transitionIn: TransitionType; runtimeTransition?: RuntimeTransitionSpec } {
  const refKind = style.runtimeTransitionRecipe?.kind || style.preferredTransition || 'whip_pan_blur';
  const rawKind = seg?.runtimeTransition?.kind || seg?.transitionIn;
  const chosenKind: TransitionType = VALID_TRANSITIONS.includes(rawKind)
    ? rawKind
    : fallbackAllowed
      ? refKind
      : 'none';

  if (chosenKind === 'none') {
    return { transitionIn: 'none', runtimeTransition: undefined };
  }

  const rt = seg?.runtimeTransition || {};
  const recipe = style.runtimeTransitionRecipe;
  return {
    transitionIn: chosenKind,
    runtimeTransition: {
      kind: chosenKind,
      durationFrames: Math.max(4, Math.min(7, Number(rt.durationFrames ?? recipe?.durationFrames ?? 6))),
      direction: ['left', 'right', 'up', 'down', 'in', 'out'].includes(rt.direction)
        ? rt.direction
        : recipe?.direction || 'right',
      primaryColor:
        typeof rt.primaryColor === 'string' && /^#[0-9A-Fa-f]{3,6}$/.test(rt.primaryColor)
          ? rt.primaryColor
          : recipe?.primaryColor || style.primaryAccent,
      secondaryColor:
        typeof rt.secondaryColor === 'string' && /^#[0-9A-Fa-f]{3,6}$/.test(rt.secondaryColor)
          ? rt.secondaryColor
          : recipe?.secondaryColor || style.secondaryAccent || '#BFFF0A',
      intensity: Math.max(0.32, Math.min(0.62, Number(rt.intensity ?? recipe?.intensity ?? 0.48))),
      blurPx: Math.max(0, Math.min(18, Number(rt.blurPx ?? recipe?.blurPx ?? 10))),
      chromaticOffsetPx: Math.max(
        0,
        Math.min(14, Number(rt.chromaticOffsetPx ?? recipe?.chromaticOffsetPx ?? 8))
      ),
    },
  };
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
  videoQueries: Map<string, string>;
  sfxQueries: Map<string, string>;
  finalDurationSec: number;
} {
  const briefs = new Map<string, string>();
  const imageQueries = new Map<string, string>();
  const videoQueries = new Map<string, string>();
  const sfxQueries = new Map<string, string>();
  const N = timedWords.length;

  if (N === 0) {
    return {
      briefs,
      imageQueries,
      videoQueries,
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
          runtimeEffect: style.runtimeEffectRecipe,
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
      if (isLast || (span >= 2.4 && (pauseAfter > 0.25 || /[.!?]$/.test(styledWords[i].text) || span >= 4.0))) {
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
  const maxZoom = Math.max(1.04, Math.min(1.18, style.zoomIntensity || 1.07));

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

    const visualMode: 'fullscreen' | 'split_pip' | 'overlay' =
      seg.motionMode === 'fullscreen' && segDur >= 1.45
        ? 'fullscreen'
        : seg.motionMode === 'overlay'
          ? 'overlay'
          : style.layoutMode === 'split_pip_bottom'
            ? 'split_pip'
            : 'fullscreen';

    const { transitionIn, runtimeTransition } = buildRuntimeTransitionForSegment(
      seg,
      style,
      wantsMotion && i > 0
    );

    const clampAngle = (v: unknown, min: number, max: number, fallback: number) => {
      const n = Number(v);
      return Number.isFinite(n) ? +Math.max(min, Math.min(max, n)).toFixed(2) : fallback;
    };

    const zoomFrom = clampAngle(seg.zoomFrom, 1.0, 1.18, i % 2 === 0 ? 1.0 : maxZoom);
    const zoomTo = clampAngle(seg.zoomTo, 1.0, 1.18, i % 2 === 0 ? maxZoom : 1.01);
    const panXFrom = clampAngle(seg.panXFrom, -24, 24, i % 2 === 0 ? -8 : 8);
    const panXTo = clampAngle(seg.panXTo, -24, 24, i % 2 === 0 ? 8 : -8);
    const panYFrom = clampAngle(seg.panYFrom, -14, 14, i % 3 === 0 ? -4 : 4);
    const panYTo = clampAngle(seg.panYTo, -14, 14, i % 3 === 0 ? 4 : -4);
    const rotateDegFrom = clampAngle(seg.rotateDegFrom, -2.2, 2.2, 0);
    const rotateDegTo = clampAngle(seg.rotateDegTo, -2.2, 2.2, 0);

    const imgTypeFromAsset: PixabayImageType =
      seg.assetType === 'pixabay_vector'
        ? 'vector'
        : seg.assetType === 'pixabay_illustration'
          ? 'illustration'
          : seg.assetType === 'pixabay_photo'
            ? 'photo'
            : 'all';
    const isVideoBeat =
      seg.assetType === 'pixabay_video' ||
      seg.assetType === 'open_source_video' ||
      (!seg.imageQuery && typeof seg.videoQuery === 'string' && seg.videoQuery.trim().length > 0);
    const cleanImgQ = typeof seg.imageQuery === 'string' ? seg.imageQuery.trim() : '';
    const cleanVidQ = typeof seg.videoQuery === 'string' ? seg.videoQuery.trim() : '';

    if (wantsMotion && segDur > MAX_MOTION_DURATION_SEC + 0.25) {
      const maxSplitTime = start + 2.3;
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
      if (isVideoBeat && cleanVidQ) {
        videoQueries.set(headId, cleanVidQ);
      } else if (cleanImgQ) {
        imageQueries.set(
          headId,
          imgTypeFromAsset === 'all' ? cleanImgQ : `${imgTypeFromAsset}:${cleanImgQ}`
        );
      }
      if (typeof seg.sfxQuery === 'string' && seg.sfxQuery.trim()) {
        sfxQueries.set(headId, seg.sfxQuery.trim());
      }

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
        zoomTo: 1.05,
        panXFrom,
        panXTo,
        panYFrom,
        panYTo,
        rotateDegFrom,
        rotateDegTo,
        transitionIn,
        runtimeTransition,
        runtimeEffect: style.runtimeEffectRecipe,
        words: headWords,
        _dropSegment: Boolean(seg.dropSegment),
        runtimeMotion: {
          mode: visualMode,
          label: seg.motionLabel || headline,
          bgColor: style.cardBgColor || '#17143A',
          headline,
          subline: typeof seg.subline === 'string' ? seg.subline.trim() : undefined,
          metricValue:
            (typeof seg.metricValue === 'string' && seg.metricValue.trim()) ||
            extractSpokenMetricToken(headWords.map((w) => w.text).join(' ')),
          badgeText: typeof seg.badgeText === 'string' ? seg.badgeText.trim() : undefined,
          mediaQuery: isVideoBeat ? cleanVidQ || undefined : cleanImgQ || undefined,
          mediaType: isVideoBeat && cleanVidQ ? 'video' : cleanImgQ ? imgTypeFromAsset : undefined,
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
        zoomTo: maxZoom,
        panXFrom: -panXFrom,
        panXTo: -panXTo,
        panYFrom,
        panYTo,
        rotateDegFrom: 0,
        rotateDegTo: 0,
        transitionIn: 'none',
        runtimeEffect: style.runtimeEffectRecipe,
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
        if (isVideoBeat && cleanVidQ) {
          videoQueries.set(id, cleanVidQ);
        } else if (cleanImgQ) {
          imageQueries.set(
            id,
            imgTypeFromAsset === 'all' ? cleanImgQ : `${imgTypeFromAsset}:${cleanImgQ}`
          );
        }
      }
      if (typeof seg.sfxQuery === 'string' && seg.sfxQuery.trim()) {
        sfxQueries.set(id, seg.sfxQuery.trim());
      }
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
        zoomFrom,
        zoomTo,
        panXFrom,
        panXTo,
        panYFrom,
        panYTo,
        rotateDegFrom,
        rotateDegTo,
        transitionIn,
        runtimeTransition,
        runtimeEffect: style.runtimeEffectRecipe,
        words: enrichedWords,
        _dropSegment: Boolean(seg.dropSegment),
        runtimeMotion: wantsMotion
          ? {
              mode: visualMode,
              label: seg.motionLabel || headline,
              bgColor: style.cardBgColor || '#17143A',
              headline,
              subline: typeof seg.subline === 'string' ? seg.subline.trim() : undefined,
              metricValue:
                (typeof seg.metricValue === 'string' && seg.metricValue.trim()) ||
                extractSpokenMetricToken(enrichedWords.map((w) => w.text).join(' ')),
              badgeText: typeof seg.badgeText === 'string' ? seg.badgeText.trim() : undefined,
              mediaQuery: isVideoBeat ? cleanVidQ || undefined : cleanImgQ || undefined,
              mediaType: isVideoBeat && cleanVidQ ? 'video' : cleanImgQ ? imgTypeFromAsset : undefined,
            }
          : undefined,
      });
    }
  }

  if (removeSilences) {
    let surviving = output.filter((s) => !s._dropSegment);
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
          runtimeTransition: isFirstChunk ? cleanSeg.runtimeTransition : undefined,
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
        if (segDur < 1.25 || motionSeen >= 6) {
          c.type = 'a_roll';
          c.runtimeMotion = undefined;
          c.transitionIn = 'none';
          c.runtimeTransition = undefined;
        } else {
          motionSeen++;
        }
      }
      if (mi === 0) {
        c.transitionIn = 'none';
        c.runtimeTransition = undefined;
      } else if (c.transitionIn !== 'none') {
        if (transitionsSeen >= 3 || c.startSec - lastTransitionSec < 3.6) {
          c.transitionIn = 'none';
          c.runtimeTransition = undefined;
        } else {
          transitionsSeen++;
          lastTransitionSec = c.startSec;
        }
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
          if (
            style.runtimeTransitionRecipe &&
            style.runtimeTransitionRecipe.kind !== 'none' &&
            transitionsSeen < 3 &&
            picked.startSec - lastTransitionSec >= 3.6
          ) {
            picked.transitionIn = style.runtimeTransitionRecipe.kind;
            picked.runtimeTransition = {
              ...style.runtimeTransitionRecipe,
              durationFrames: Math.min(7, style.runtimeTransitionRecipe.durationFrames || 6),
              intensity: Math.min(0.55, style.runtimeTransitionRecipe.intensity || 0.45),
            };
            transitionsSeen++;
            lastTransitionSec = picked.startSec;
          }
          picked.runtimeMotion = {
            mode,
            label: phrase,
            bgColor: style.cardBgColor || '#17143A',
            headline: phrase,
          };
          if (!briefs.has(picked.id)) {
            briefs.set(
              picked.id,
              `Custom animated AI vector illustration & kinetic typography matching "${picked.words.map((w) => w.text).join(' ')}"`
            );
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
          startSec: +Math.max(newStart, Math.min(newEnd - 0.04, +(w.startSec + offset).toFixed(3))).toFixed(3),
          endSec: +Math.min(
            newEnd,
            Math.max(newStart + 0.06, +(w.endSec + offset).toFixed(3))
          ).toFixed(3),
        })),
      });
      packedCursor = newEnd;
    }

    if (packed.length > 0) {
      return {
        segments: packed,
        briefs,
        imageQueries,
        videoQueries,
        sfxQueries,
        finalDurationSec: packed[packed.length - 1].endSec,
      };
    }
  }

  let nonSilenceTransitions = 0;
  let lastNonSilenceTransSec = -10;
  const finalSegs: TimelineSegment[] = output.map(({ _dropSegment: _unused, ...seg }, idx) => {
    let transitionIn = seg.transitionIn || 'none';
    let runtimeTransition = seg.runtimeTransition;
    if (idx === 0 || transitionIn === 'none') {
      transitionIn = 'none';
      runtimeTransition = undefined;
    } else if (nonSilenceTransitions >= 3 || seg.startSec - lastNonSilenceTransSec < 3.6) {
      transitionIn = 'none';
      runtimeTransition = undefined;
    } else {
      nonSilenceTransitions++;
      lastNonSilenceTransSec = seg.startSec;
    }
    return {
      ...seg,
      transitionIn,
      runtimeTransition,
      sourceStartSec: seg.startSec,
      sourceEndSec: seg.endSec,
    };
  });
  return {
    segments: finalSegs,
    briefs,
    imageQueries,
    videoQueries,
    sfxQueries,
    finalDurationSec: durationSec,
  };
}

/**
 * Generates bespoke runtime AI motion graphics + Pixabay photos/illustrations/vectors/videos.
 */
export async function generateRuntimeMotionScenesCore(
  apiKey: string,
  segments: TimelineSegment[],
  briefs: Map<string, string>,
  style: StyleDNA,
  imageQueries: Map<string, string> = new Map(),
  videoQueries: Map<string, string> = new Map(),
  pixabayImageResolver?: (
    prompt: string,
    mode: 'fullscreen' | 'split_pip' | 'overlay',
    spokenContext: string,
    segId: string
  ) => Promise<{ url: string; query: string } | null>,
  videoResolver?: (
    query: string,
    seed: string
  ) => Promise<{ url: string; query: string } | null>
): Promise<void> {
  const motionSegs = segments.filter((s) => s.type === 'motion_highlight');
  if (motionSegs.length === 0) return;

  // 1. Resolve Pixabay photos/illustrations/vectors & Pixabay B-roll videos
  const resolvedImages = new Map<string, string>();
  const resolvedVideos = new Map<string, string>();

  const imageJobs: Array<{
    segId: string;
    prompt: string;
    imageType: PixabayImageType;
    mode: 'fullscreen' | 'split_pip' | 'overlay';
    spokenContext: string;
  }> = [];
  const videoJobs: Array<{ segId: string; query: string }> = [];

  for (let i = 0; i < Math.min(motionSegs.length, 6); i++) {
    const seg = motionSegs[i];
    const rm = seg.runtimeMotion;
    if (rm?.imageUrl) {
      resolvedImages.set(seg.id, rm.imageUrl);
      continue;
    }
    if (rm?.videoBrollUrl) {
      resolvedVideos.set(seg.id, rm.videoBrollUrl);
      continue;
    }

    const imgQ = (imageQueries.get(seg.id) || '').trim();
    const vidQ = (videoQueries.get(seg.id) || '').trim();
    const explicitQ = (rm?.mediaQuery || '').trim();
    const spokenContext =
      seg.words.map((w) => w.text).join(' ').trim() || rm?.headline || rm?.label || '';

    if (vidQ || (explicitQ && rm?.mediaType === 'video' && !imgQ)) {
      videoJobs.push({ segId: seg.id, query: vidQ || explicitQ });
    } else if ((imgQ || explicitQ) && imageJobs.length < 4) {
      const explicitType: PixabayImageType =
        rm?.mediaType === 'photo' || rm?.mediaType === 'illustration' || rm?.mediaType === 'vector'
          ? rm.mediaType
          : 'all';
      const parsed = parseTypedMediaQuery(imgQ || explicitQ, explicitType);
      imageJobs.push({
        segId: seg.id,
        prompt: parsed.query,
        imageType: parsed.imageType,
        mode: rm?.mode || 'split_pip',
        spokenContext,
      });
    }
  }

  // Run Pixabay visuals & Pixabay B-roll video lookups with reel-wide URL deduplication
  // so repeated topics (e.g. "gold") never display identical photos/videos across scenes.
  const usedPixabayUrls = new Set<string>();
  const runSalt = Date.now() % 10000;

  const runImageQueue = async () => {
    for (let idx = 0; idx < imageJobs.length; idx++) {
      const job = imageJobs[idx];
      try {
        if (pixabayImageResolver) {
          const typedQ =
            job.imageType === 'all' ? job.prompt : `${job.imageType}:${job.prompt}`;
          const res = await pixabayImageResolver(
            typedQ,
            job.mode,
            job.spokenContext,
            `${job.segId}_${idx}_${runSalt}`
          );
          if (res?.url) resolvedImages.set(job.segId, res.url);
          continue;
        }
        const res = await fetchPixabayInlineDataUrl(
          job.prompt,
          job.imageType,
          `${job.segId}_${idx}_${runSalt}`,
          usedPixabayUrls
        );
        if (res?.dataUrl) {
          resolvedImages.set(job.segId, res.dataUrl);
        }
      } catch {
        // Fall back smoothly to AI vector motion if Pixabay lookup fails
      }
    }
  };

  const runVideoQueue = async () => {
    for (let idx = 0; idx < videoJobs.length; idx++) {
      const job = videoJobs[idx];
      try {
        if (videoResolver) {
          const res = await videoResolver(job.query, `${job.segId}_${idx}_${runSalt}`);
          if (res?.url) resolvedVideos.set(job.segId, res.url);
          continue;
        }
        const res = await resolvePixabayVideoAsset(
          job.query,
          `${job.segId}_${idx}_${runSalt}`,
          3_900_000,
          usedPixabayUrls
        );
        if (res?.url) {
          resolvedVideos.set(
            job.segId,
            `/api/media-proxy?url=${encodeURIComponent(res.url)}`
          );
        }
      } catch {
        // Fall back cleanly to AI vector scene if video lookup fails
      }
    }
  };

  await Promise.all([runImageQueue(), runVideoQueue()]);

  const sceneRequests = motionSegs.slice(0, 6).map((seg) => {
    const rm = seg.runtimeMotion;
    const primaryImg = resolvedImages.get(seg.id) || rm?.imageUrl || null;
    const brollVid = resolvedVideos.get(seg.id) || rm?.videoBrollUrl || null;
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
        'Bespoke runtime AI motion graphic matched to reference video aesthetic',
      hasPixabayVisual: Boolean(primaryImg),
      hasPixabayVideo: Boolean(brollVid),
    };
  });

  if (apiKey) {
    const cardPalette = style.cardBgColor || '#17143A';
    const isLightPalette = /^#(?:F|E|D)[0-9A-F]{5}$/i.test(cardPalette.trim());
    const isRedAccent = (style.primaryAccent || '').toUpperCase() === '#D90429';

    try {
      const prompt = `You are a Principal Motion-Graphics Art Director crafting bespoke runtime Canvas/SVG visuals for a vertical (1080x1920) Reel.
ZERO templates! Design custom artwork & animated motion layers matching the Cloned Reference Video Style:
- Reference Name: "${style.presetName || 'Reference Style'}"
- Backdrop Palette: ${cardPalette} (${isLightPalette ? 'editorial light -> pair with crisp #17143A ink & vibrant accents' : 'deep studio backdrop -> pair with crisp #FFFFFF type & neon highlights'})
- Primary Accent: ${style.primaryAccent || '#6B2CF5'} | Secondary Accent: ${style.secondaryAccent || '#BFFF0A'}
- Color Grade Mood: ${style.runtimeEffectRecipe?.colorGrade || 'neutral'}
${isRedAccent ? '- Bold crimson accent matches red_marker headline boxes & editorial_grid backgrounds!' : ''}

SCENES TO DESIGN ON THE SPOT (ALL IN ONE RESPONSE):
${JSON.stringify(sceneRequests)}

DESIGN RULES PER SCENE:
1. Custom Vector Artwork ("kind": "svg_path") — NEVER draw stars/sparkles:
   - Write distinctive custom SVG "pathD" illustrations in a 0..100 x 0..100 coordinate space tailored to each sentence's exact meaning (rocket, brain circuit, flame, crown, shield, clock, waveform, coin stack, mountain peak, lightning bolt, compass, lens).
   - Animate smoothly using "draw_stroke", "float_y", "pulse_scale", "spin_slow", or "grow_up".
2. Composition Without Collisions:
   - When BOTH "hasPixabayVisual": false AND "hasPixabayVideo": false -> place a centerpiece hero visual in "center_hero" ("svg_path", "chart_bars", "trend_line", "progress_ring", or "checklist_pills") plus 1-2 corner accents ("top_left_accent", "top_right_accent", "left_wing", "right_wing").
   - When "hasPixabayVisual": true OR "hasPixabayVideo": true -> keep the center clean ("photoLayout": "floating_card" or "tilted_badge") and place ONLY 1-2 clean vector accents ("orbit_ring", "arrow_pointer", or custom "svg_path" — NEVER stars!) in corner/wing slots!
   - Never reuse the same "slot" inside one scene.
3. ZERO FAKE NUMBERS: NEVER invent fake metrics like "10X" or "100%". Only include numbers in "kickerBadge" or "centerLabel" when "spokenMetric" is present.`;

      const json = await callGeminiWithFallback(
        apiKey,
        {
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.55,
            maxOutputTokens: 8192,
            responseMimeType: 'application/json',
            responseSchema: STAGE2_MOTION_SCHEMA,
            thinkingConfig: { thinkingLevel: 'low' },
          },
        },
        24000
      );

      const txt = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (txt) {
        const parsed = parseGeminiJson(txt);
        if (Array.isArray(parsed.scenes)) {
          for (const sc of parsed.scenes) {
            const target = motionSegs.find((m) => m.id === sc.segmentId);
            if (!target || !sc.headline) continue;

            const nbImgUrl = resolvedImages.get(target.id);
            const osVidUrl = resolvedVideos.get(target.id);
            const hasCenterMedia = Boolean(nbImgUrl || osVidUrl);

            const usedSlots = new Set<string>();
            const defaultSlotOrder = hasCenterMedia
              ? ['top_right_accent', 'top_left_accent', 'right_wing', 'left_wing']
              : ['center_hero', 'top_right_accent', 'top_left_accent', 'right_wing'];
            const safeVectors = Array.isArray(sc.vectors)
              ? sc.vectors
                  .filter((v: any) => v?.kind !== 'spark_star')
                  .slice(0, 4)
                  .map((v: any, vIdx: number) => {
                    let chosenSlot: string =
                      v?.slot || defaultSlotOrder[vIdx % defaultSlotOrder.length];
                    if (hasCenterMedia && chosenSlot === 'center_hero') {
                      chosenSlot = 'top_right_accent';
                    }
                    if (usedSlots.has(chosenSlot)) {
                      chosenSlot =
                        defaultSlotOrder.find((s) => !usedSlots.has(s)) ||
                        defaultSlotOrder[vIdx % defaultSlotOrder.length];
                    }
                    usedSlots.add(chosenSlot);
                    return {
                      kind: v?.kind && v.kind !== 'spark_star' ? v.kind : 'orbit_ring',
                      slot: chosenSlot,
                    pathD: typeof v?.pathD === 'string' ? v.pathD : undefined,
                    fillColor: typeof v?.fillColor === 'string' ? v.fillColor : undefined,
                    strokeColor: typeof v?.strokeColor === 'string' ? v.strokeColor : undefined,
                    strokeWidth: typeof v?.strokeWidth === 'number' ? v.strokeWidth : undefined,
                    anim: v?.anim || 'pop_in',
                    delayMs: typeof v?.delayMs === 'number' ? v.delayMs : 60 + vIdx * 120,
                    ringPct: typeof v?.ringPct === 'number' ? v.ringPct : undefined,
                    centerLabel: typeof v?.centerLabel === 'string' ? v.centerLabel : undefined,
                    items: Array.isArray(v?.items) ? v.items.slice(0, 3) : undefined,
                    bars: Array.isArray(v?.bars) ? v.bars.slice(0, 4) : undefined,
                  };
                })
              : [];

            const aiScene: AiMotionScene = {
              bgStyle: sc.bgStyle || (isRedAccent ? 'editorial_grid' : 'radial_glow'),
              bgColor: sc.bgColor || cardPalette,
              accentColor: sc.accentColor || style.primaryAccent || '#6B2CF5',
              secondaryAccent: sc.secondaryAccent || style.secondaryAccent || '#BFFF0A',
              entrance: sc.entrance || 'pop_spring',
              headline: String(sc.headline).trim().slice(0, 44),
              headlineStyle:
                sc.headlineStyle || (isRedAccent ? 'red_marker' : 'sans_bold'),
              subline: typeof sc.subline === 'string' ? sc.subline.trim().slice(0, 56) : undefined,
              kickerBadge:
                typeof sc.kickerBadge === 'string' && sc.kickerBadge.trim()
                  ? sc.kickerBadge.trim().slice(0, 22)
                  : undefined,
              photoLayout: hasCenterMedia
                ? sc.photoLayout && sc.photoLayout !== 'none'
                  ? sc.photoLayout
                  : 'floating_card'
                : 'none',
              vectors: safeVectors,
            };

            target.runtimeMotion = {
              mode: ['fullscreen', 'split_pip', 'overlay'].includes(sc.mode)
                ? sc.mode
                : target.runtimeMotion?.mode || 'split_pip',
              label: sc.label || aiScene.headline,
              headline: aiScene.headline,
              subline: aiScene.subline,
              metricValue: target.runtimeMotion?.metricValue,
              mediaQuery: target.runtimeMotion?.mediaQuery,
              mediaType: target.runtimeMotion?.mediaType,
              imageUrl: nbImgUrl || target.runtimeMotion?.imageUrl,
              videoBrollUrl: osVidUrl || target.runtimeMotion?.videoBrollUrl,
              bgColor: aiScene.bgColor,
              aiScene,
            };
          }
        }
      }
    } catch (err) {
      console.warn(
        'Stage 2 AI motion graphics fell back cleanly to local vector builder:',
        err instanceof Error ? err.message : err
      );
    }
  }

  for (let i = 0; i < motionSegs.length; i++) {
    const seg = motionSegs[i];
    if (!seg.runtimeMotion?.aiScene) {
      const nbImg = resolvedImages.get(seg.id) || seg.runtimeMotion?.imageUrl || null;
      const osVid = resolvedVideos.get(seg.id) || seg.runtimeMotion?.videoBrollUrl || null;
      const spokenFull = seg.words.map((w) => w.text).join(' ');
      const prevQuery = seg.runtimeMotion?.mediaQuery;
      const prevType = seg.runtimeMotion?.mediaType;
      seg.runtimeMotion = {
        ...buildStyledVectorFallback({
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
          photoDataUrl: nbImg,
          videoBrollUrl: osVid,
          metricValue: seg.runtimeMotion?.metricValue || extractSpokenMetricToken(spokenFull),
        }),
        mediaQuery: prevQuery,
        mediaType: prevType,
      };
    }
  }
}

/**
 * Serverless Stage 1: Verbatim Audio ASR + Reference-Matched Cut/Angle/Transition Timeline
 */
export async function generateCaptionsTimelineFromAudio(
  input: ServerlessCaptionsInput
): Promise<{
  project: ReelProject;
  motionBriefs: Record<string, string>;
  motionImageQueries: Record<string, string>;
  motionVideoQueries: Record<string, string>;
  sfxQueries: Record<string, string>;
}> {
  const apiKey = process.env.GEMINI_API_KEY;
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

  const asrJson = await callGeminiWithFallback(apiKey, {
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

  const resolvedStyle: StyleDNA = {
    ...DEFAULT_STYLE_DNA,
    ...input.style,
  };

  let directorParsed: any = {};
  if (verbatimWords.length > 0) {
    try {
      const directorPrompt = buildStage1DirectorPrompt(
        input.durationSec,
        verbatimWords,
        resolvedStyle,
        input.speechWindows
      );
      const directorJson = await callGeminiWithFallback(apiKey, {
        contents: [{ parts: [{ text: directorPrompt }] }],
        generationConfig: {
          temperature: 0.35,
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

  const { segments, briefs, imageQueries, videoQueries, sfxQueries, finalDurationSec } =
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
          moodLabel:
            resolvedStyle.bgmMoodHint ||
            `${resolvedStyle.presetName || 'reference'} instrumental beat`,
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
    editingStyleId: resolvedStyle.id,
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
    motionVideoQueries: Object.fromEntries(videoQueries.entries()),
    sfxQueries: Object.fromEntries(sfxQueries.entries()),
  };
}
