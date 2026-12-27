import {
  CaptionAnimationStyle,
  ColorGradeProfile,
  ReelProject,
  TimelineSegment,
  TransitionType,
  WordStyle,
} from '../src/types/timeline';
import { callGeminiWithFallback, parseGeminiJson } from './geminiConfig';
import { generateRuntimeMotionScenes } from './geminiDirector';

const AI_EDIT_SCHEMA = {
  type: 'OBJECT',
  required: ['summary'],
  properties: {
    summary: { type: 'STRING' },
    removeSegmentIds: { type: 'ARRAY', items: { type: 'STRING' } },
    keepOnlySegmentIds: { type: 'ARRAY', items: { type: 'STRING' } },
    removeAllMotion: { type: 'BOOLEAN' },
    removeMotionSegmentIds: { type: 'ARRAY', items: { type: 'STRING' } },
    makeMotionSegments: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['segmentId', 'mode', 'brief'],
        properties: {
          segmentId: { type: 'STRING' },
          mode: { type: 'STRING', enum: ['split_pip', 'fullscreen', 'overlay'] },
          brief: { type: 'STRING' },
          imageQuery: { type: 'STRING' },
          videoQuery: { type: 'STRING' },
        },
      },
    },
    wordEdits: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        required: ['segmentId', 'findText', 'replaceText'],
        properties: {
          segmentId: { type: 'STRING' },
          findText: { type: 'STRING' },
          replaceText: { type: 'STRING' },
          style: { type: 'STRING' },
        },
      },
    },
    styleUpdates: {
      type: 'OBJECT',
      properties: {
        captionFontSizePx: { type: 'NUMBER' },
        captionYPct: { type: 'NUMBER' },
        wordsPerBeat: { type: 'NUMBER' },
        captionCase: { type: 'STRING', enum: ['natural', 'uppercase', 'lowercase'] },
        captionAnimation: {
          type: 'STRING',
          enum: [
            'spring_pop',
            'slide_up',
            'karaoke_glow',
            'bounce_drop',
            'blur_reveal',
            'type_snap',
            'wave_float',
            'rotate_tilt',
            'wipe_left',
            'slam_zoom',
          ],
        },
        primaryAccent: { type: 'STRING' },
        secondaryAccent: { type: 'STRING' },
        colorGrade: {
          type: 'STRING',
          enum: [
            'neutral',
            'warm_film',
            'teal_orange',
            'high_contrast',
            'moody_dark',
            'vibrant_pop',
            'neon_cyber',
          ],
        },
        transitionKind: {
          type: 'STRING',
          enum: [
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
          ],
        },
        bgmEnabled: { type: 'BOOLEAN' },
        sfxEnabled: { type: 'BOOLEAN' },
      },
    },
  },
};

function repackSegmentsContiguously(segments: TimelineSegment[]): {
  segments: TimelineSegment[];
  durationSec: number;
} {
  let cursor = 0;
  const packed: TimelineSegment[] = [];

  for (const seg of segments) {
    const dur = Math.max(0.25, +(seg.endSec - seg.startSec).toFixed(3));
    const shift = cursor - seg.startSec;
    const newStart = +cursor.toFixed(3);
    const newEnd = +(cursor + dur).toFixed(3);

    packed.push({
      ...seg,
      startSec: newStart,
      endSec: newEnd,
      words: seg.words.map((w) => ({
        ...w,
        startSec: +Math.max(newStart, +(w.startSec + shift).toFixed(3)).toFixed(3),
        endSec: +Math.min(
          newEnd,
          Math.max(newStart + 0.06, +(w.endSec + shift).toFixed(3))
        ).toFixed(3),
      })),
    });
    cursor = newEnd;
  }

  return {
    segments: packed,
    durationSec: packed.length > 0 ? packed[packed.length - 1].endSec : 0,
  };
}

export async function applyAiEditToProject(
  project: ReelProject,
  instruction: string
): Promise<{ project: ReelProject; summary: string }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error('GEMINI_API_KEY is missing in .env');

  const segSummary = project.segments.map((s, idx) => ({
    index: idx,
    id: s.id,
    type: s.type,
    motionMode: s.runtimeMotion?.mode,
    startSec: s.startSec,
    endSec: s.endSec,
    text: s.words.map((w) => w.text).join(' '),
  }));

  const prompt = `You are a live AI Video Director & Motion Editor inside a reference-driven Reels studio (NO templates).
Apply the user's editing changes directly to their current Reel project.

USER INSTRUCTION (may be Tanglish, Hinglish, or English):
"${instruction}"

CURRENT PROJECT (${project.durationSec.toFixed(2)}s, refStyle="${project.style.presetName}", fontSize=${project.style.captionFontSizePx}, wordsPerBeat=${project.style.wordsPerBeat}, bgm=${project.style.bgmEnabled}, sfx=${project.style.sfxEnabled}):
SEGMENTS:
${JSON.stringify(segSummary, null, 2)}

INSTRUCTIONS:
- Only populate fields needed to fulfill the user's request.
- Cut/keep unwanted parts via "removeSegmentIds" or "keepOnlySegmentIds".
- Fix caption words or word emphasis styles via "wordEdits".
- Add custom runtime AI visuals / Pixabay photos, illustrations & vectors ("imageQuery") / Pixabay videos ("videoQuery") via "makeMotionSegments"; remove them via "removeAllMotion" or "removeMotionSegmentIds".
- Adjust live colors, animations, transitions ("transitionKind"), color grading ("colorGrade"), BGM or SFX via "styleUpdates".
- Always return a concise friendly "summary".`;

  const json = await callGeminiWithFallback(apiKey, {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: 'application/json',
      responseSchema: AI_EDIT_SCHEMA,
      thinkingConfig: { thinkingLevel: 'low' },
    },
  });

  const txt = json?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!txt) throw new Error('AI editor returned an empty response');
  const plan = parseGeminiJson(txt);

  let nextSegments: TimelineSegment[] = project.segments.map((s) => ({
    ...s,
    words: s.words.map((w) => ({ ...w })),
    runtimeMotion: s.runtimeMotion ? { ...s.runtimeMotion } : undefined,
  }));
  let nextStyle = { ...project.style };

  if (Array.isArray(plan.keepOnlySegmentIds) && plan.keepOnlySegmentIds.length > 0) {
    const keepSet = new Set<string>(plan.keepOnlySegmentIds);
    const filtered = nextSegments.filter((s) => keepSet.has(s.id));
    if (filtered.length > 0) nextSegments = filtered;
  }
  if (Array.isArray(plan.removeSegmentIds) && plan.removeSegmentIds.length > 0) {
    const rmSet = new Set<string>(plan.removeSegmentIds);
    const filtered = nextSegments.filter((s) => !rmSet.has(s.id));
    if (filtered.length > 0) nextSegments = filtered;
  }

  if (Array.isArray(plan.wordEdits)) {
    for (const we of plan.wordEdits) {
      const seg = nextSegments.find((s) => s.id === we.segmentId);
      if (!seg) continue;
      const targetLower = String(we.findText || '').trim().toLowerCase();
      for (const w of seg.words) {
        if (w.text.toLowerCase().includes(targetLower) || w.text.toLowerCase() === targetLower) {
          if (we.replaceText) w.text = String(we.replaceText).trim();
          if (we.style) w.style = we.style as WordStyle;
        }
      }
    }
  }

  if (plan.removeAllMotion) {
    nextSegments = nextSegments.map((s) => ({
      ...s,
      type: 'a_roll',
      runtimeMotion: undefined,
      transitionIn: 'none',
      runtimeTransition: undefined,
    }));
  } else if (Array.isArray(plan.removeMotionSegmentIds) && plan.removeMotionSegmentIds.length > 0) {
    const rmM = new Set<string>(plan.removeMotionSegmentIds);
    nextSegments = nextSegments.map((s) =>
      rmM.has(s.id)
        ? { ...s, type: 'a_roll', runtimeMotion: undefined, transitionIn: 'none', runtimeTransition: undefined }
        : s
    );
  }

  const briefsForNewMotion = new Map<string, string>();
  const imagesForNewMotion = new Map<string, string>();
  const videosForNewMotion = new Map<string, string>();
  const newMotionTargets: TimelineSegment[] = [];
  if (Array.isArray(plan.makeMotionSegments)) {
    for (const mm of plan.makeMotionSegments) {
      const seg = nextSegments.find((s) => s.id === mm.segmentId);
      if (!seg) continue;
      seg.type = 'motion_highlight';
      seg.runtimeMotion = {
        mode: mm.mode || 'split_pip',
        label: mm.brief || 'Highlight',
        bgColor: nextStyle.cardBgColor || '#17143A',
        mediaQuery: typeof mm.imageQuery === 'string' && mm.imageQuery.trim() ? mm.imageQuery.trim() : mm.videoQuery?.trim(),
        html: '',
        css: '',
      };
      briefsForNewMotion.set(seg.id, mm.brief || 'Highlight');
      if (typeof mm.imageQuery === 'string' && mm.imageQuery.trim()) {
        imagesForNewMotion.set(seg.id, mm.imageQuery.trim());
      }
      if (typeof mm.videoQuery === 'string' && mm.videoQuery.trim()) {
        videosForNewMotion.set(seg.id, mm.videoQuery.trim());
      }
      newMotionTargets.push(seg);
    }
  }

  if (plan.styleUpdates && typeof plan.styleUpdates === 'object') {
    const u = plan.styleUpdates;
    if (typeof u.captionFontSizePx === 'number') {
      nextStyle.captionFontSizePx = Math.max(36, Math.min(90, u.captionFontSizePx));
    }
    if (typeof u.captionYPct === 'number') {
      nextStyle.captionYPct = Math.max(20, Math.min(82, u.captionYPct));
    }
    if (typeof u.wordsPerBeat === 'number') {
      nextStyle.wordsPerBeat = Math.max(1, Math.min(3, Math.round(u.wordsPerBeat)));
    }
    if (u.captionCase) nextStyle.captionCase = u.captionCase;
    if (u.captionAnimation) {
      nextStyle.captionAnimation = u.captionAnimation as CaptionAnimationStyle;
      nextSegments = nextSegments.map((s) => ({
        ...s,
        captionAnimation: u.captionAnimation as CaptionAnimationStyle,
      }));
    }
    if (typeof u.primaryAccent === 'string') nextStyle.primaryAccent = u.primaryAccent;
    if (typeof u.secondaryAccent === 'string') nextStyle.secondaryAccent = u.secondaryAccent;
    if (u.colorGrade) {
      nextStyle.runtimeEffectRecipe = {
        ...nextStyle.runtimeEffectRecipe,
        colorGrade: u.colorGrade as ColorGradeProfile,
      };
    }
    if (u.transitionKind) {
      const kind = u.transitionKind as TransitionType;
      nextStyle.preferredTransition = kind;
      nextSegments = nextSegments.map((s) =>
        s.type === 'motion_highlight'
          ? {
              ...s,
              transitionIn: kind,
              runtimeTransition: {
                kind,
                durationFrames: 7,
                direction: 'right',
                primaryColor: nextStyle.primaryAccent,
                secondaryColor: nextStyle.secondaryAccent,
                intensity: 0.65,
              },
            }
          : s
      );
    }
    if (typeof u.bgmEnabled === 'boolean') nextStyle.bgmEnabled = u.bgmEnabled;
    if (typeof u.sfxEnabled === 'boolean') nextStyle.sfxEnabled = u.sfxEnabled;
  }

  if (newMotionTargets.length > 0) {
    await generateRuntimeMotionScenes(
      apiKey,
      newMotionTargets,
      briefsForNewMotion,
      nextStyle,
      imagesForNewMotion,
      videosForNewMotion
    );
  }

  const repacked = repackSegmentsContiguously(nextSegments);

  const updatedProject: ReelProject = {
    ...project,
    style: nextStyle,
    durationSec: repacked.durationSec || project.durationSec,
    segments: repacked.segments,
  };

  return {
    project: updatedProject,
    summary: String(plan.summary || 'Updated clip timeline and styling.'),
  };
}
