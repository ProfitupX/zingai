import { CAPTION_TEMPLATES, applyMixStylesToWords } from '../src/types/captionTemplates';
import {
  CaptionAnimationStyle,
  ReelProject,
  TimelineSegment,
  WordStyle,
} from '../src/types/timeline';
import { callGeminiWithRetry, generateRuntimeMotionScenes } from './geminiDirector';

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
    templateId: { type: 'STRING' },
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
        bgmEnabled: { type: 'BOOLEAN' },
        sfxEnabled: { type: 'BOOLEAN' },
        disableTransitions: { type: 'BOOLEAN' },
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

  const templateList = CAPTION_TEMPLATES.map((t) => `${t.id} (${t.name}: ${t.tag})`).join(', ');

  const prompt = `You are a live AI Video & Caption Editor inside a Reels studio.
The user wants changes applied directly to their current edited Reel project.

USER INSTRUCTION (may be Tanglish, Hinglish, or English):
"${instruction}"

CURRENT PROJECT (${project.durationSec.toFixed(2)}s, style="${project.style.presetName}", fontSize=${project.style.captionFontSizePx}, wordsPerBeat=${project.style.wordsPerBeat}, bgm=${project.style.bgmEnabled}, sfx=${project.style.sfxEnabled}):
SEGMENTS:
${JSON.stringify(segSummary, null, 2)}

AVAILABLE TEMPLATES:
${templateList}

INSTRUCTIONS:
- Only populate fields needed to fulfill the user's request!
- If the user says to cut/remove/delete unwanted parts (e.g. "first part cut paniru", "remove clapping", "cut where I say X"), list their exact segment "id"s in "removeSegmentIds".
- If the user says "keep only X to Y", put the kept segment IDs in "keepOnlySegmentIds".
- If the user wants caption wording fixes or highlights, use "wordEdits".
- If the user asks to change caption style/size/animation/wordsPerBeat or turn BGM/SFX/transitions on or off, set "templateId" and/or "styleUpdates".
- If the user asks to add a motion graphic on a part, add it in "makeMotionSegments"; if they ask to remove motion graphics, set "removeAllMotion": true or "removeMotionSegmentIds".
- Always return a short friendly "summary" explaining what was updated.`;

  const model = process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite';
  const json = await callGeminiWithRetry(apiKey, model, {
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
  const plan = JSON.parse(txt.replace(/^```json\s*/i, '').replace(/```$/i, '').trim());

  let nextSegments: TimelineSegment[] = project.segments.map((s) => ({
    ...s,
    words: s.words.map((w) => ({ ...w })),
    runtimeMotion: s.runtimeMotion ? { ...s.runtimeMotion } : undefined,
  }));
  let nextStyle = { ...project.style };

  // 1. Cut / Keep segments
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

  // 2. Word text / style edits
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

  // 3. Remove or Add motion graphics
  if (plan.removeAllMotion) {
    nextSegments = nextSegments.map((s) => ({
      ...s,
      type: 'a_roll',
      runtimeMotion: undefined,
      transitionIn: 'none',
    }));
  } else if (Array.isArray(plan.removeMotionSegmentIds) && plan.removeMotionSegmentIds.length > 0) {
    const rmM = new Set<string>(plan.removeMotionSegmentIds);
    nextSegments = nextSegments.map((s) =>
      rmM.has(s.id) ? { ...s, type: 'a_roll', runtimeMotion: undefined, transitionIn: 'none' } : s
    );
  }

  const briefsForNewMotion = new Map<string, string>();
  const newMotionTargets: TimelineSegment[] = [];
  if (Array.isArray(plan.makeMotionSegments)) {
    for (const mm of plan.makeMotionSegments) {
      const seg = nextSegments.find((s) => s.id === mm.segmentId);
      if (!seg) continue;
      seg.type = 'motion_highlight';
      seg.runtimeMotion = {
        mode: mm.mode || 'split_pip',
        label: mm.brief || 'Highlight',
        bgColor: nextStyle.cardBgColor || '#F7F1EB',
        html: '',
        css: '',
      };
      briefsForNewMotion.set(seg.id, mm.brief || 'Highlight');
      newMotionTargets.push(seg);
    }
  }

  // 4. Template & Style Updates
  if (plan.templateId) {
    const tpl = CAPTION_TEMPLATES.find((t) => t.id === plan.templateId);
    if (tpl) {
      nextStyle = { ...nextStyle, ...tpl.patch, id: tpl.id, presetName: tpl.name };
      nextSegments = nextSegments.map((s) => ({
        ...s,
        captionAnimation: tpl.patch.captionAnimation,
        words: applyMixStylesToWords(s.words, tpl),
      }));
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
    if (typeof u.bgmEnabled === 'boolean') nextStyle.bgmEnabled = u.bgmEnabled;
    if (typeof u.sfxEnabled === 'boolean') nextStyle.sfxEnabled = u.sfxEnabled;
    if (u.disableTransitions) {
      nextStyle.preferredTransition = 'none';
      nextSegments = nextSegments.map((s) => ({ ...s, transitionIn: 'none' }));
    }
  }

  if (newMotionTargets.length > 0) {
    await generateRuntimeMotionScenes(apiKey, newMotionTargets, briefsForNewMotion, nextStyle);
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
