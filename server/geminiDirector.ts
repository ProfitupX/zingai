import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { ensureMixedTypography } from '../src/types/captionTemplates';
import { WORLDWIDE_EDITING_PRESETS } from '../src/types/editingStyles';
import { resolveLanguagePreset } from '../src/types/languages';
import {
  CaptionMode,
  CaptionWord,
  CustomBgmSpec,
  CustomSfxSpec,
  DEFAULT_STYLE_DNA,
  ReelProject,
  StyleDNA,
  TimelineSegment,
  TransitionType,
  WordStyle,
} from '../src/types/timeline';
import { composeCustomBgm, synthesizeCustomSfx } from './customAudioSynth';
import { extractSpeechWindowsFromWav, SilenceGap, SpeechWindow } from './mediaProcessor';
import {
  fetchMotionGraphicPhotoAsset,
  fetchRealBgmAsset,
  fetchRealSfxAsset,
} from './realMediaFetcher';

interface GeminiDirectorInput {
  projectId: string;
  title: string;
  videoUrl: string;
  sourceVideoPath: string;
  audioWavPath: string;
  durationSec: number;
  languageId: string;
  customLanguageName?: string;
  captionMode: CaptionMode;
  style: StyleDNA;
  editingStyleId?: string;
  removeSilences: boolean;
  silences: SilenceGap[];
}

interface RawTimedWord {
  text: string;
  startSec: number;
  endSec: number;
}

const VALID_WORD_STYLES: WordStyle[] = [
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
];

const MAX_MOTION_DURATION_SEC = 2.5;

function parseGeminiJson(rawText: string): any {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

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
1. ENGLISH/LATIN LETTERS ONLY (CRITICAL!): Every single word MUST be written strictly in ASCII English/Latin letters (A-Z, a-z, 0-9, punctuation) — NEVER output native Tamil (அ-ஹ), Hindi (अ-ह), Malayalam, Arabic, or other non-Latin Unicode characters! Example: write "Maths-um Science-um unakku rocket engineer aagurathukku help pannum", NEVER "மேக்ஸும் சயின்சும்".
2. TRANSCRIBE FILLERS ACCURATELY SO WE CAN CUT THEM: If the speaker hesitates or says filler sounds ("uh", "uhh", "um", "umm", "ah", "ahh", "hmm", "erm", "haan"), transcribe them as separate filler words with exact timestamps (so our clean-cut engine can slice them out smoothly!). Still skip crowd applause or pure silence.
3. Capture 100% of spoken words in exact chronological order from Window 1 to the final Window — DO NOT skip real spoken words! Zero paraphrasing and zero re-ordering.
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

  // 1. Expand any accidental multi-word chunks proportionally by character weight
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

  // 2. Enforce strict monotonic ordering with clean clamping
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

  // 3. De-crush guard: if >= 4 consecutive words got squeezed to <= 0.11s each inside a larger speech window, expand gently across available voiced room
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
          const weights = flat
            .slice(runStart, runEnd)
            .map((w) => Math.max(2, w.text.length));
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
  const allowedList = cloned?.allowedWordStyles?.length
    ? cloned.allowedWordStyles
    : VALID_WORD_STYLES;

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
      : `DYNAMIC MOTION GRAPHICS + EXACT FRAMED GOOGLE/ENTITY IMAGES (HIGH RETENTION MIX!):
- Keep spoken storytelling clear (~45%-55% clean "a_roll" speaker captions) while weaving frequent visual variety!
- Choose **${
          style.highlightFrequency === 'high' ? '5 to 8' : '4 to 6'
        }** key moments (1.3s to 2.4s each) across the whole timeline to turn into type="motion_highlight" animated editorial scenes — DO NOT make only 1 or 2!
- Aim for a cinematic 50/50 mix: half **animated vector SVG illustrations / charts / workflows** (\`"imageQuery": ""\`), and half **exact real-photo-framed motion cards** where a concrete brand, device, person, car, app, or place is mentioned!
- Pick "motionMode":
  * "split_pip" (keep speaker live below while animated graphics or framed photo plays cleanly in the upper 55% stage)
  * "fullscreen" (bold 1.4s-2.2s full-bleed motion scene for stats, product reveals, hooks, comparisons, or workflows)
  * "overlay" (compact glowing top floating badge over speaker)
- Write vivid art-direction in "motionBrief" (e.g., "Tilted dark neon frame showcasing OnePlus smartphone photo with rising benchmark badge & kinetic headline", "Glowing animated 3-bar exponential growth chart with +300% counter pill", "Minimal split comparison cards showing raw chaos vs clean AI flow").
- CRITICAL EXACT PHOTO RULE FOR "imageQuery":
  * Only fill "imageQuery" (2-4 English words) when a real photo clearly matches a concrete thing spoken in that cut — ALWAYS include the EXACT brand/model/person name spoken (e.g., speaker says "OnePlus" -> \`"OnePlus smartphone"\`, NEVER generic \`"mobile phone"\`; speaker says "iPhone" -> \`"iPhone 16 Pro"\`; speaker says "Virat" -> \`"Virat Kohli"\`). Leave "imageQuery": "" for stats, percentages, checklists, and abstract ideas!`;

  const typographyGuidance = cloned
    ? `STRICT 1:1 CLONE WORD STYLES: Use strictly [${allowedList.join(', ')}].`
    : `RICH MIXED TYPOGRAPHY & LIGHT TRANSITIONS:
- Across every 10-16 words, AT LEAST 7 to 12 words MUST use varied expressive styles (~20% "regular" max, ~80% dynamic mix across "bold", "serif_italic", "script", "highlight_box", "lime_sticker", "pink_glow", "underline", "circle_sketch", "outline_stroke", "gradient_text", "mono_badge", "marker_highlight", "shadow_3d"). Avoid repeating consecutive heavy boxes!
- SELECTIVE POLISHED TRANSITIONS: Set "transitionIn": "none" on normal speaking segments. Pick a crisp light transition ("light_sweep", "whip_zoom", "accent_wipe", or "zoom_burst") ONLY when entering 2 to 4 key "motion_highlight" beats (NEVER spamming transitions on every cut!).`;

  return `You are an elite Reels Editorial Director, Raw-Footage Tight-Cut Editor, Motion-Graphics Art Director, and Sound Designer.
FIRST polish the raw recording by finding all stutters, repeated false-starts, hesitations & unnecessary chatter, THEN build the highest-retention edit plan for these ${words.length} verbatim words (raw duration: ${durationSec.toFixed(2)}s).

VERIFIED INDEXED WORDS (index:word[start-end]):
${indexedWords}

SPEECH WINDOWS:
${speechWindows.map((w, i) => `#${i + 1}: ${w.startSec.toFixed(2)}s-${w.endSec.toFixed(2)}s`).join(' | ')}

${styleChoiceInstruction}

${highlightGuidance}

UNIQUE AUDIO DESIGN PER VIDEO (CRITICAL!):
- Keep spoken voice crystal clear! Zero noisy SFX spam on every cut.
- Compose a topic-tailored "customBgmSpec" with an ultra-specific English search moodLabel matched specifically to THIS video's spoken vibe (e.g., "upbeat tamil electronic synth 116bpm", "deep focused startup lofi guitar", "dark cinematic ambition trap") AND unique chord/tempo parameters so every video sounds distinct!
- Provide specific "sfxQuery" (e.g. "whoosh air transition", "pop bell chime", "subtle ui click") + "customSfxSpec" ONLY on "motion_highlight" entries!

RAW-TO-PERFECT VIDEO CLEANING & SEGMENT RULES (STRICT):
1. REPEATED WORDS, STAMMERS, RETAKES & UNNECESSARY CLIPS ("discardWordIndices" + "dropSegment"):
   - Speakers often say a sentence wrong, stutter, repeat words ("namma namma", "so basically... sorry basically"), say "uhh/umm/ahh/haan", test the mic ("hello check"), or stall.
   - Put EVERY word index belonging to aborted false-starts, duplicate stutters, throat-clears, or off-topic junk into "discardWordIndices" AND set "dropSegment": true on junk intro/outro chatter segments so the edited timeline plays ONLY the cleanest, tightest, mistake-free performance!
2. "segments" MUST cover EVERY word index from 0 to ${words.length - 1} contiguously in order (seg[0].wordStartIdx = 0, seg[i].wordStartIdx = seg[i-1].wordEndIdx + 1, seg[last].wordEndIdx = ${words.length - 1})! Split cleanly at punctuation or pauses (~2s-5s per a_roll segment, <=2.5s per motion_highlight).
3. "wordStyles" MUST have length ${words.length} (one style per word index 0..${words.length - 1}).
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

function buildContiguousTimelineFromWords(
  rawSegments: any[] | undefined,
  rawWordStyles: any[] | undefined,
  timedWords: RawTimedWord[],
  durationSec: number,
  style: StyleDNA,
  removeSilences: boolean,
  silences: SilenceGap[],
  speechWindows: SpeechWindow[],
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
          id: uuidv4(),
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

  // Attach requested WordStyle per word index + track raw clean-cut flags for stutters/retakes
  const styledWords: Array<CaptionWord & { _origIdx: number }> = timedWords.map((tw, idx) => {
    const candidate = Array.isArray(rawWordStyles) ? rawWordStyles[idx] : undefined;
    const wStyle: WordStyle = VALID_WORD_STYLES.includes(candidate) ? candidate : 'regular';
    return {
      id: uuidv4(),
      text: tw.text,
      startSec: tw.startSec,
      endSec: tw.endSec,
      style: wStyle,
      _origIdx: idx,
    };
  });

  // Normalize segment index ranges so EVERY word 0..N-1 is included contiguously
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
    // Fallback: chunk neatly every ~3.5s at natural pauses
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
      const clampedEnd = isLastSeg
        ? N - 1
        : Math.max(cursorIdx, Math.min(N - 1, requestedEnd));
      slices.push({ startIdx: cursorIdx, endIdx: clampedEnd, raw: seg });
      cursorIdx = clampedEnd + 1;
    }
    if (cursorIdx < N && slices.length > 0) {
      slices[slices.length - 1].endIdx = N - 1;
    }
  }

  // Compute gapless pause-midpoint timestamps covering 0.00 -> durationSec contiguously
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
    const wantsVisualBeat = wantsMotion;
    const beatType = wantsMotion ? 'motion_highlight' : 'a_roll';
    const segDur = end - start;

    const chosenTransition: TransitionType =
      VALID_TRANSITIONS.includes(seg.transitionIn) && seg.transitionIn !== 'none'
        ? seg.transitionIn
        : wantsVisualBeat && style.preferredTransition && style.preferredTransition !== 'none'
          ? style.preferredTransition
          : 'none';

    const visualMode: 'fullscreen' | 'split_pip' | 'overlay' =
      seg.motionMode === 'fullscreen' || seg.motionMode === 'overlay'
        ? seg.motionMode
        : style.layoutMode === 'split_pip_bottom'
          ? 'split_pip'
          : 'fullscreen';

    // Clamp visual B-roll & motion segments <= 2.5s at clean word boundaries so visuals stay punchy!
    if (wantsVisualBeat && segDur > MAX_MOTION_DURATION_SEC + 0.25) {
      const maxSplitTime = start + 2.25;
      let splitPos = enrichedWords.findIndex((w, wIdx) => wIdx >= 1 && w.startSec >= maxSplitTime);
      if (splitPos === -1) {
        splitPos = enrichedWords.length;
      }
      const headWords = enrichedWords.slice(0, splitPos);
      const tailWords = enrichedWords.slice(splitPos);

      const headLastEnd = headWords[headWords.length - 1]?.endSec ?? start + 1.8;
      const tailFirstStart = tailWords[0]?.startSec ?? end;
      const splitAt = +Math.max(
        start + 1.2,
        Math.min(end - 0.35, maxSplitTime, (headLastEnd + tailFirstStart) / 2)
      ).toFixed(3);

      const headId = uuidv4();
      if (wantsMotion) {
        briefs.set(
          headId,
          typeof seg.motionBrief === 'string' && seg.motionBrief.trim()
            ? seg.motionBrief.trim()
            : seg.motionLabel || headWords.map((w) => w.text).join(' ')
        );
        if (typeof seg.imageQuery === 'string' && seg.imageQuery.trim()) {
          imageQueries.set(headId, seg.imageQuery.trim());
        }
      }
      if (typeof seg.sfxQuery === 'string' && seg.sfxQuery.trim()) {
        sfxQueries.set(headId, seg.sfxQuery.trim());
      }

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
        runtimeMotion: wantsMotion
          ? {
              mode: visualMode,
              label: seg.motionLabel || 'Motion Highlight',
              bgColor: style.cardBgColor || '#F7F1EB',
              html: '',
              css: '',
            }
          : undefined,
      });

      output.push({
        id: uuidv4(),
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
      const id = uuidv4();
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
              label: seg.motionLabel || 'Motion Highlight',
              bgColor: style.cardBgColor || '#F7F1EB',
              html: '',
              css: '',
            }
          : undefined,
      });
    }
  }

  // Gapless Tight-Flow Compactor: cuts "uhh/ahh/umm" fillers + thinking pauses (>0.36s) and joins smoothly on 30fps boundaries
  if (removeSilences && output.length > 0) {
    let surviving = output.filter((s) => !s._dropSegment && s.words.length > 0);
    if (surviving.length === 0) {
      surviving = output.filter((s) => s.words.length > 0);
    }
    if (surviving.length === 0) {
      surviving = output;
    }

    const FILLER_RE = /^(uh+|um+|ah+|eh+|oh+|hmm+|hm+|erm+|err+|haan+|aaa+|mm+)$/i;
    const snap30 = (sec: number) => Math.round(sec * 30) / 30;

    const tightChunks: TimelineSegment[] = [];
    for (const seg of surviving) {
      const { _dropSegment: _unused, ...cleanSeg } = seg;

      // Remove fillers ("uhh/umm/ahh"), Gemini-flagged retakes (discardWordIndices) & consecutive duplicate stutters ("namma namma" -> keeps clean second take!)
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

        // Collapse accidental consecutive duplicate stutters ("the the", "epdi epdi") -> drop the earlier stutter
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

      const segWords = cleanRawList.length > 0 ? cleanRawList : [];
      if (segWords.length === 0) {
        // Every word in this segment was flagged as filler/retake -> cut this entire messy clip cleanly!
        continue;
      }

      // Split whenever pause OR cut retake/stutter gap exceeds 0.32s so slow thinking gaps are joined tightly!
      const wordRuns: CaptionWord[][] = [];
      let currentRun: CaptionWord[] = [segWords[0]];
      for (let wi = 1; wi < segWords.length; wi++) {
        const prevW = segWords[wi - 1];
        const currW = segWords[wi];
        const pauseGap = currW.startSec - prevW.endSec;
        if (pauseGap > 0.32) {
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
        // Tight breath margins (~0.08s) so words join like rapid confident speech without gaps
        const rawSrcStart = Math.max(cleanSeg.sourceStartSec, firstW.startSec - 0.08);
        const rawSrcEnd = Math.min(cleanSeg.sourceEndSec, lastW.endSec + 0.1);

        const srcStart = +Math.max(0, snap30(rawSrcStart)).toFixed(3);
        const srcEnd = +Math.max(srcStart + 0.3, snap30(rawSrcEnd)).toFixed(3);
        const dur = srcEnd - srcStart;

        // Skip tiny isolated 1-word noise/grunt fragments (<0.42s) between pauses
        if (wordRuns.length > 1 && dur < 0.42 && runWords.length === 1 && firstW.text.length <= 4) {
          return;
        }

        const isFirstChunk = rIdx === 0;
        tightChunks.push({
          ...cleanSeg,
          id: isFirstChunk ? cleanSeg.id : uuidv4(),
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

    // Re-merge adjacent chunks whose boundary gap is <= 0.16s so there are zero micro-cuts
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

    // Keep up to 8 animated motion/photo beats & max 4 light selective transitions so videos feel dynamically edited
    let motionSeen = 0;
    let transitionsSeen = 0;
    for (let mi = 0; mi < mergedChunks.length; mi++) {
      const c = mergedChunks[mi];
      if (c.type === 'motion_highlight') {
        motionSeen++;
        if (motionSeen > 8) {
          c.type = 'a_roll';
          c.runtimeMotion = undefined;
        }
      }

      if (mi === 0) {
        c.transitionIn = 'none';
      } else if (c.transitionIn !== 'none') {
        transitionsSeen++;
        if (transitionsSeen > 4) {
          c.transitionIn = 'none';
        }
      } else if (c.type === 'motion_highlight' && transitionsSeen < 3) {
        c.transitionIn =
          style.preferredTransition && style.preferredTransition !== 'none'
            ? style.preferredTransition
            : 'light_sweep';
        transitionsSeen++;
      }
    }

    // Ensure rich visual pacing whenever highlights are enabled (top up evenly to 4-5 motion/illustration cuts if Stage 1B emitted too few!)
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
          // Avoid back-to-back motion cuts unless no other spacing exists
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
            bgColor: style.cardBgColor || '#17143A',
            html: '',
            css: '',
          };
          if (!briefs.has(picked.id)) {
            briefs.set(
              picked.id,
              `Animated vector motion illustration & editorial kinetic card highlighting: "${picked.words.map((w) => w.text).join(' ')}"`
            );
          }
          if (picked.transitionIn === 'none' && transitionsSeen < 3) {
            picked.transitionIn =
              style.preferredTransition && style.preferredTransition !== 'none'
                ? style.preferredTransition
                : 'light_sweep';
            transitionsSeen++;
          }
          added++;
        }
      }
    }

    // Pack surviving tight clips contiguously from 0.000s aligned to 30fps frames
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

  // Fallback / Clean-cuts disabled: strip internal _dropSegment flag cleanly
  const cleanOutput: TimelineSegment[] = output.map(({ _dropSegment: _unused, ...rest }) => rest);
  const finalDurationSec = cleanOutput[cleanOutput.length - 1]?.endSec || durationSec;
  return { segments: cleanOutput, briefs, imageQueries, sfxQueries, finalDurationSec };
}

export async function callGeminiWithRetry(
  apiKey: string,
  primaryModel: string,
  bodyObj: any,
  fallbackChain = [
    primaryModel,
    'gemini-3-flash-preview',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3.5-flash',
  ],
  timeoutMs = 45000
): Promise<any> {
  const modelsToTry = fallbackChain.filter((m, i, arr) => Boolean(m) && arr.indexOf(m) === i);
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
        console.warn(`${lastError}; switching to next model...`);
        break;
      }

      if (response.ok) {
        console.log(`✅ Gemini succeeded with model: ${model}`);
        return response.json();
      }

      const errText = await response.text();
      lastError = `Gemini API error (${response.status} on ${model}): ${errText}`;

      // If a fallback model rejects thinkingConfig, strip thinkingConfig and retry once on that model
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

      console.warn(`${model} returned ${response.status}; switching to next model...`);
      await new Promise((r) => setTimeout(r, 300));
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
  required: ['title', 'rawMaterialsPlan', 'chosenEditingStyleId', 'discardWordIndices', 'customBgmSpec', 'wordStyles', 'segments'],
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
          motionLabel: { type: 'STRING' },
          motionBrief: { type: 'STRING' },
          imageQuery: { type: 'STRING' },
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

/**
 * Stage 2: Dedicated Free-Tier Gemini Motion-Graphics, Framed-Photo & Vector Illustration Architect (batched in parallel).
 */
export async function generateRuntimeMotionScenes(
  apiKey: string,
  segments: TimelineSegment[],
  briefs: Map<string, string>,
  style: StyleDNA,
  imageQueries: Map<string, string> = new Map()
): Promise<void> {
  const motionSegs = segments.filter((s) => s.type === 'motion_highlight');
  if (motionSegs.length === 0) return;

  // Resolve exact verified photos in parallel (Google Search / Wikipedia / Vision accuracy check)
  const resolvedPhotos = await Promise.all(
    motionSegs.map(async (seg, idx) => {
      const explicitQuery = imageQueries.get(seg.id)?.trim();
      if (!explicitQuery) return null;
      // Keep crisp variety: up to ~half of the motion cuts carry framed exact photos while the rest render pure vector SVG scenes
      if (idx > 3 && motionSegs.length > 4) return null;
      return fetchMotionGraphicPhotoAsset(explicitQuery).catch(() => null);
    })
  );

  const motionModel = process.env.GEMINI_MOTION_MODEL || 'gemini-3-flash-preview';

  const sceneRequests = motionSegs.map((seg, idx) => {
    const photo = resolvedPhotos[idx];
    return {
      segmentId: seg.id,
      durationSec: +(seg.endSec - seg.startSec).toFixed(2),
      mode: seg.runtimeMotion?.mode || 'split_pip',
      label: seg.runtimeMotion?.label || 'Highlight',
      spokenText: seg.words.map((w) => w.text).join(' '),
      brief: briefs.get(seg.id) || seg.runtimeMotion?.label || 'Animated editorial vector illustration',
      photoAssetUrl: photo?.url || null,
      photoSubject: photo?.query || null,
    };
  });

  // Batch into groups of 3 scenes concurrently so 4-8 scenes finish fast (<10s) with rich SVG detail
  const batches: Array<typeof sceneRequests> = [];
  for (let i = 0; i < sceneRequests.length; i += 3) {
    batches.push(sceneRequests.slice(i, i + 3));
  }

  try {
    await Promise.all(
      batches.map(async (batch) => {
        const prompt = `You are an elite Apple Keynote / Kurzgesagt / Linear Motion Graphics & Vector Illustration Director.
Design bespoke, studio-quality **animated SVG illustrations, framed photo motion cards & CSS @keyframes scenes** for these ${batch.length} vertical (1080x1920) Reel scenes.

DESIGN SYSTEM PALETTE:
- Card Background: ${style.cardBgColor || '#131126'} (prefer deep rich #131126 / #17143A or high-contrast #5546FF / #F4F2FF)
- Primary Accent: ${style.primaryAccent || '#5546FF'}
- Secondary Neon Accent: ${style.secondaryAccent || '#BFFF0A'} (also pair #FF7BCA coral-pink or #7FE3FF sky cyan!)
- Fonts available: 'Syne', 'Montserrat', 'Playfair Display', 'Space Grotesk', 'JetBrains Mono', 'Inter', 'Caveat'

SCENES TO ILLUSTRATE & ANIMATE:
${JSON.stringify(batch, null, 2)}

ELITE MOTION GRAPHICS + EXACT FRAMED PHOTO RULES:
1. WHEN \`photoAssetUrl\` IS PROVIDED (NON-NULL):
   - NEVER render a plain unstyled image! Embed \`<img class="hero-img" src="<exact photoAssetUrl>" alt="" />\` INSIDE a bespoke **animated motion graphics frame**:
     * Examples: sleek dark glass card with neon border (\`border: 4px solid #BFFF0A; box-shadow: 10px 10px 0 #5546FF;\`), circular spotlight portrait ring, tilted device card, or split showcase panel!
     * Animate the \`<img>\` (\`object-fit: cover;\`) using smooth CSS Ken-Burns zoom/pan \`@keyframes\`, layer a kinetic floating callout badge, bold+italic serif headline, and animated inline \`<svg>\` arrows, rings, sparkles, or accent graphs around it!
   - NEVER alter or replace \`photoAssetUrl\`, and NEVER invent external \`https://\` URLs!
2. WHEN \`photoAssetUrl\` IS NULL:
   - Include a crisp center-piece inline \`<svg width="580" height="320" viewBox="0 0 580 320">\` (keep compact inside split_pip/overlay!) containing **10 to 16 rich vector elements** tailored to \`spokenText\` & \`brief\` using \`<defs>\` gradients (\`linearGradient\`, \`radialGradient\`) and glow \`<filter>\`.
3. CHOREOGRAPHED CSS @KEYFRAMES MOTION GRAPHICS:
   - Animate **multiple staggered beats** inside [0s .. durationSec] (\`animation: ... both;\` — e.g. \`strokeDraw\`, \`popSpring\`, \`floatBob\`, \`barRise\`, \`pulseRing\`, \`kenBurns\`) peaking inside 0.0s–1.35s!
   - ALWAYS declare \`transform-box: fill-box; transform-origin: center;\` on animated SVG shapes so rotations/scales stay centered!
   - Never use SMIL \`<animate>\` or \`<script>\`.
4. SAFE ZONE LAYOUT & READABILITY:
   - "split_pip": renders in TOP 55% (1080x1056) above speaker; pack illustration/photo card + headline compactly centered inside \`max-width: 920px\`.
   - "fullscreen": fills 1080x1920 boldly; keep hero artwork & headline in TOP 66% so bottom y=79% stays clear for live captions!
   - "overlay": compact floating card (\`background: rgba(19,17,38,0.90); border: 2px solid #BFFF0A; border-radius: 24px; padding: 18px 28px;\`).
5. STRICT SAFETY: Return ONLY valid JSON matching schema. ZERO <script>, zero @import rules, zero external https:// image links.`;

        const json = await callGeminiWithRetry(
          apiKey,
          motionModel,
          {
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: 0.55,
              responseMimeType: 'application/json',
              responseSchema: STAGE2_MOTION_SCHEMA,
              thinkingConfig: { thinkingLevel: 'low' },
            },
          },
          [
            motionModel,
            'gemini-3-flash-preview',
            'gemini-3.5-flash',
            'gemini-3.5-flash-lite',
            'gemini-3.1-flash-lite',
          ],
          45000
        );

        const txt = json?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!txt) return;
        const parsed = parseGeminiJson(txt);
        if (!Array.isArray(parsed.scenes)) return;

        for (const sc of parsed.scenes) {
          const target = motionSegs.find((m) => m.id === sc.segmentId);
          if (target && sc.html && sc.css) {
            let finalCss = String(sc.css);
            if (!/@keyframes\s+/i.test(finalCss)) {
              finalCss += `\n@keyframes cgPop{0%{opacity:0;transform:scale(0.9) translateY(18px)}100%{opacity:1;transform:scale(1) translateY(0)}}\n@keyframes cgFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}\nsvg,.hero-img{transform-box:fill-box;transform-origin:center;animation:cgPop 0.5s ease-out both, cgFloat 3s 0.5s ease-in-out infinite}`;
            }
            target.runtimeMotion = {
              mode: ['fullscreen', 'split_pip', 'overlay'].includes(sc.mode)
                ? sc.mode
                : target.runtimeMotion?.mode || 'split_pip',
              label: sc.label || target.runtimeMotion?.label || 'Highlight',
              bgColor: sc.bgColor || style.cardBgColor || '#131126',
              html: String(sc.html),
              css: finalCss,
            };
          }
        }
      })
    );
  } catch (err) {
    console.warn(
      'Stage 2 motion illustration gen fell back to animated SVG vector card:',
      err instanceof Error ? err.message : err
    );
  }

  // Ensure every motion_highlight segment has an animated vector illustration even on offline fallback
  for (const seg of motionSegs) {
    if (!seg.runtimeMotion?.html) {
      const title =
        seg.runtimeMotion?.label || seg.words.slice(0, 3).map((w) => w.text).join(' ') || 'Key Insight';
      const accent = style.primaryAccent || '#5546FF';
      const neon = style.secondaryAccent || '#BFFF0A';
      seg.runtimeMotion = {
        mode: seg.runtimeMotion?.mode || 'split_pip',
        label: title,
        bgColor: style.cardBgColor || '#17143A',
        css: `
          @keyframes popSpring { 0% { opacity:0; transform:scale(0.84) translateY(28px); } 100% { opacity:1; transform:scale(1) translateY(0); } }
          @keyframes drawArc { 0% { stroke-dashoffset: 620; } 100% { stroke-dashoffset: 0; } }
          @keyframes spinSlow { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
          @keyframes barGrow { 0% { transform: scaleY(0.15); opacity:0.3; } 100% { transform: scaleY(1); opacity:1; } }
          .scene-wrap { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:24px; padding:42px; width:100%; }
          .vec-stage { animation: popSpring 0.55s cubic-bezier(0.2,0.85,0.25,1) both; }
          .ring-draw { stroke-dasharray: 620; animation: drawArc 1.1s 0.08s ease-out both; }
          .orb-spin { transform-box: fill-box; transform-origin: center; animation: spinSlow 6s linear infinite; }
          .bar-1 { transform-box: fill-box; transform-origin: bottom center; animation: barGrow 0.6s 0.12s ease-out both; }
          .bar-2 { transform-box: fill-box; transform-origin: bottom center; animation: barGrow 0.65s 0.24s ease-out both; }
          .bar-3 { transform-box: fill-box; transform-origin: bottom center; animation: barGrow 0.7s 0.36s ease-out both; }
          .pill { background:${accent}; border:3px solid #17143A; box-shadow:6px 6px 0 ${neon}; color:#FFF; font-family:'Montserrat',sans-serif; font-weight:900; font-size:52px; padding:18px 40px; border-radius:24px; text-align:center; animation: popSpring 0.6s 0.16s ease-out both; }
        `,
        html: `
          <div class="scene-wrap">
            <svg class="vec-stage" width="480" height="300" viewBox="0 0 480 300" fill="none">
              <defs>
                <linearGradient id="gBar" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="${neon}"/>
                  <stop offset="100%" stop-color="${accent}"/>
                </linearGradient>
              </defs>
              <rect x="44" y="28" width="392" height="244" rx="34" fill="#17143A" stroke="${neon}" stroke-width="5"/>
              <circle class="ring-draw" cx="155" cy="150" r="76" stroke="${accent}" stroke-width="10" stroke-linecap="round"/>
              <path class="orb-spin" d="M155 108 L166 139 L198 150 L166 161 L155 192 L144 161 L112 150 L144 139 Z" fill="${neon}"/>
              <rect class="bar-1" x="268" y="164" width="34" height="72" rx="10" fill="url(#gBar)"/>
              <rect class="bar-2" x="318" y="124" width="34" height="112" rx="10" fill="#FF7BCA"/>
              <rect class="bar-3" x="368" y="82" width="34" height="154" rx="10" fill="${neon}"/>
            </svg>
            <div class="pill">${title}</div>
          </div>
        `,
      };
    }
  }
}

export async function generateCaptionEditWithGemini(
  input: GeminiDirectorInput
): Promise<ReelProject> {
  const apiKey = process.env.GEMINI_API_KEY;
  const stage1Model = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';

  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is missing in .env');
  }

  const audioBuffer = fs.readFileSync(input.audioWavPath);
  const audioBase64 = audioBuffer.toString('base64');
  const speechWindows = extractSpeechWindowsFromWav(input.audioWavPath);

  // Stage 1A: Pure Verbatim Audio-Anchored ASR (Zero dropped words, locked to physical voice windows!)
  const asrPrompt = buildStage1AsrPrompt(
    input.durationSec,
    input.languageId,
    input.customLanguageName,
    input.captionMode,
    speechWindows
  );

  const asrJson = await callGeminiWithRetry(apiKey, stage1Model, {
    contents: [
      {
        parts: [
          {
            inlineData: {
              mimeType: 'audio/wav',
              data: audioBase64,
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
      thinkingConfig: {
        thinkingLevel: 'medium',
      },
    },
  });

  const asrText = asrJson?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!asrText) {
    throw new Error('Gemini ASR returned empty transcript');
  }

  let asrParsed: any;
  try {
    asrParsed = parseGeminiJson(asrText);
  } catch (err) {
    throw new Error(`Failed to parse Gemini ASR JSON: ${(err as Error).message}`);
  }

  const verbatimWords = normalizeVerbatimWords(
    asrParsed.words,
    input.durationSec,
    speechWindows
  );

  // Stage 1B: Editorial Director + Raw-Take Cleaner + Worldwide Style Auto-Picker + Unique BGM/SFX
  let directorParsed: any = {};
  if (verbatimWords.length > 0) {
    try {
      const directorPrompt = buildStage1DirectorPrompt(
        input.durationSec,
        verbatimWords,
        input.style,
        speechWindows,
        input.editingStyleId
      );
      const directorJson = await callGeminiWithRetry(apiKey, stage1Model, {
        contents: [{ parts: [{ text: directorPrompt }] }],
        generationConfig: {
          temperature: 0.3,
          responseMimeType: 'application/json',
          responseSchema: STAGE1B_DIRECTOR_SCHEMA,
          thinkingConfig: {
            thinkingLevel: 'low',
          },
        },
      });
      const directorText = directorJson?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (directorText) {
        directorParsed = parseGeminiJson(directorText);
      }
    } catch (err) {
      console.warn(
        'Stage 1B Director fell back to automatic pause-split segments:',
        err instanceof Error ? err.message : err
      );
    }
  }

  // Merge AI-chosen Worldwide Editing Style when user picked Auto-Best (or keep explicit style)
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
      speechWindows,
      directorParsed.discardWordIndices
    );

  // Stage 2: Dedicated Free-Tier Gemini Motion Graphics + Framed Exact Photo Scene Coding
  await generateRuntimeMotionScenes(apiKey, segments, briefs, resolvedStyle, imageQueries);

  // Unique Per-Video Audio Engine (seeded by input.projectId so every video gets unique BGM & SFX!)
  const audioDir = path.resolve(process.cwd(), 'uploads', 'audio');
  fs.mkdirSync(audioDir, { recursive: true });

  let customBgmUrl: string | undefined;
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
          moodLabel: `${resolvedStyle.presetName || 'modern'} upbeat electronic lofi beat`,
          bpm: 108,
          instrument: 'warm_rhodes',
          drumStyle: 'soft_lofi',
          brightness: 0.55,
          chords: fallbackChords,
          arpOffsets: [0, 7, 12, 7],
        };

  const realBgm = await fetchRealBgmAsset(
    customBgmSpec.moodLabel || 'chill hip hop lofi',
    input.projectId
  );
  if (realBgm) {
    customBgmUrl = realBgm.url;
  } else {
    const bgmFile = composeCustomBgm(
      customBgmSpec,
      path.join(audioDir, `${input.projectId}_bgm.wav`)
    );
    customBgmUrl = `/media/audio/${encodeURIComponent(bgmFile)}`;
  }

  await Promise.all(
    segments.map(async (seg, i) => {
      const needsSfx =
        seg.type === 'motion_highlight' ||
        seg.transitionIn !== 'none';
      if (!needsSfx) return;
      const q =
        sfxQueries.get(seg.id) ||
        (seg.transitionIn !== 'none' ? 'whoosh air transition' : 'subtle pop click');
      const realSfx = await fetchRealSfxAsset(q, `${input.projectId}_${i}`);
      if (realSfx) {
        seg.customSfxUrl = realSfx.url;
        return;
      }
      const fallbackSfxSpec: CustomSfxSpec = seg.customSfxSpec || {
        kind: seg.transitionIn !== 'none' ? 'noise_sweep' : 'tone_pop',
        startFreqHz: 520,
        endFreqHz: 180,
        durationMs: 260,
      };
      const sfxFile = synthesizeCustomSfx(
        fallbackSfxSpec,
        path.join(audioDir, `${input.projectId}_sfx_${i}.wav`)
      );
      seg.customSfxUrl = `/media/audio/${encodeURIComponent(sfxFile)}`;
    })
  );

  return {
    id: input.projectId,
    title: directorParsed.title || input.title || 'Editorial Caption Reel',
    videoUrl: input.videoUrl,
    sourceVideoPath: input.sourceVideoPath,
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
    customBgmUrl,
    customBgmSpec,
    segments,
  };
}
