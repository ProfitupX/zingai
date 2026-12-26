import { RuntimeMotionCode, StyleDNA, VisualTemplateId } from '../types/timeline.js';
import { WORLDWIDE_EDITING_PRESETS } from '../types/editingStyles.js';

function escapeHtml(text: string): string {
  return (text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Extracts a genuine numeric stat ONLY if actually spoken in the words (never invents fake 10X/100%).
 */
export function extractSpokenMetricToken(text: string): string | undefined {
  if (!text) return undefined;
  const match = /\b(?:[$₹€]\s*)?\d+(?:[.,]\d+)?\s*(?:%|k|m|b|x|°|hrs?|mins?|days?|yrs?)?\b/i.exec(
    text
  );
  if (!match) return undefined;
  const token = match[0].replace(/\s+/g, '').trim();
  return token.length <= 12 ? token : undefined;
}

export function pickDefaultTemplateForStyle(
  style: StyleDNA,
  seed = 0,
  hasPhoto = false,
  hasVideo = false,
  hasDualPhoto = false,
  hasSpokenMetric = false
): VisualTemplateId {
  if (hasVideo) return 'broll_footage';
  if (hasDualPhoto) return seed % 2 === 0 ? 'split_comparison_vs' : 'photo_spotlight';
  if (hasPhoto) return 'photo_spotlight';
  if (hasSpokenMetric) return 'grid_stat_card';

  const preset = WORLDWIDE_EDITING_PRESETS.find((p) => p.id === style.id);
  const pool: VisualTemplateId[] =
    preset?.preferredTemplates?.filter(
      (t) =>
        t !== 'broll_footage' &&
        t !== 'photo_spotlight' &&
        t !== 'grid_stat_card' &&
        t !== 'split_comparison_vs'
    ) || ['progress_checklist', 'minimal_typographic_cut'];

  if (pool.length === 0) return 'minimal_typographic_cut';
  return pool[Math.abs(seed) % pool.length];
}

/**
 * Generates crisp animated HTML + CSS @keyframes + inline SVG motion graphics
 * (blending real fetched single/dual images when provided) for both live preview and export fallback.
 */
export function buildStyledVectorFallback(params: {
  label: string;
  spokenText?: string;
  mode?: 'fullscreen' | 'split_pip' | 'overlay';
  style: StyleDNA;
  variantSeed?: number;
  photoDataUrl?: string | null;
  secondaryPhotoDataUrl?: string | null;
  videoBrollUrl?: string | null;
  templateId?: VisualTemplateId;
  metricValue?: string;
  badgeText?: string;
}): RuntimeMotionCode {
  const {
    label,
    spokenText,
    mode = 'split_pip',
    style,
    variantSeed = 0,
    photoDataUrl,
    secondaryPhotoDataUrl,
    videoBrollUrl,
    templateId,
    metricValue,
    badgeText,
  } = params;

  const cleanTitle = escapeHtml((label || 'Key Highlight').trim().slice(0, 44));
  const cleanSub = escapeHtml(
    (spokenText || '').trim().replace(/\s+/g, ' ').slice(0, 60)
  );
  const spokenMetric =
    (metricValue && metricValue.trim()) ||
    extractSpokenMetricToken(`${label} ${spokenText || ''}`);

  const accent = style.primaryAccent || '#5546FF';
  const neon = style.secondaryAccent || '#BFFF0A';
  const cardBg = style.cardBgColor || '#17143A';
  const isLightBg = /^#(?:F|E|D)[0-9A-F]{5}$/i.test(cardBg.trim());
  const ink = isLightBg ? '#17143A' : '#FFFFFF';

  const resolvedTemplate =
    templateId ||
    pickDefaultTemplateForStyle(
      style,
      variantSeed,
      Boolean(photoDataUrl),
      Boolean(videoBrollUrl),
      Boolean(photoDataUrl && secondaryPhotoDataUrl),
      Boolean(spokenMetric)
    );

  // Dual image animated motion graphic card
  if (photoDataUrl && secondaryPhotoDataUrl) {
    return {
      mode,
      label: label || 'Visual Comparison',
      bgColor: cardBg,
      templateId: resolvedTemplate,
      headline: (label || 'Key Highlight').trim().slice(0, 44),
      subline: cleanSub || undefined,
      metricValue: spokenMetric,
      badgeText: badgeText || undefined,
      imageUrl: photoDataUrl,
      secondaryImageUrl: secondaryPhotoDataUrl,
      css: `
        @keyframes dualIn { 0% { opacity:0; transform:scale(0.92) translateY(24px); } 100% { opacity:1; transform:scale(1) translateY(0); } }
        @keyframes imgFloatA { 0%,100% { transform:translateY(0) rotate(-1.5deg); } 50% { transform:translateY(-8px) rotate(-0.5deg); } }
        @keyframes imgFloatB { 0%,100% { transform:translateY(0) rotate(1.5deg); } 50% { transform:translateY(-8px) rotate(0.5deg); } }
        .dual-stage { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:24px; padding:34px; width:100%; animation: dualIn 0.55s cubic-bezier(0.2,0.85,0.25,1) both; }
        .dual-row { display:flex; align-items:center; justify-content:center; gap:22px; width:100%; }
        .dual-card { width:410px; height:360px; border-radius:28px; overflow:hidden; border:4px solid ${ink}; box-shadow:8px 8px 0 ${accent}; background:#121118; }
        .dual-card.left { animation: imgFloatA 3.2s ease-in-out infinite; }
        .dual-card.right { box-shadow:8px 8px 0 ${neon}; animation: imgFloatB 3.2s 0.4s ease-in-out infinite; }
        .hero-img { width:100%; height:100%; object-fit:cover; display:block; }
        .pill-title { background:${accent}; color:#FFFFFF; border:3px solid ${ink}; box-shadow:5px 5px 0 ${neon}; font-family:'Montserrat',sans-serif; font-weight:900; font-size:40px; padding:12px 32px; border-radius:999px; text-align:center; }
      `,
      html: `
        <div class="dual-stage">
          <div class="dual-row">
            <div class="dual-card left"><img class="hero-img" src="${photoDataUrl}" alt="" /></div>
            <div class="dual-card right"><img class="hero-img" src="${secondaryPhotoDataUrl}" alt="" /></div>
          </div>
          <div class="pill-title">${cleanTitle}</div>
        </div>
      `,
    };
  }

  // Single photo blended with animated SVG rings/sparkles + kinetic caption chip
  if (photoDataUrl) {
    return {
      mode,
      label: label || 'Visual Highlight',
      bgColor: cardBg,
      templateId: resolvedTemplate,
      headline: (label || 'Key Highlight').trim().slice(0, 44),
      subline: cleanSub || undefined,
      metricValue: spokenMetric,
      badgeText: badgeText || undefined,
      imageUrl: photoDataUrl,
      css: `
        @keyframes photoCardIn { 0% { opacity:0; transform:scale(0.9) translateY(24px); } 100% { opacity:1; transform:scale(1) translateY(0); } }
        @keyframes slowZoom { 0% { transform:scale(1); } 100% { transform:scale(1.06); } }
        @keyframes sparkSpin { 0% { transform:rotate(0deg); } 100% { transform:rotate(360deg); } }
        .photo-stage { position:relative; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:22px; padding:40px; width:100%; animation: photoCardIn 0.55s cubic-bezier(0.2,0.85,0.25,1) both; }
        .photo-frame { position:relative; width:640px; height:420px; border-radius:36px; overflow:hidden; border:5px solid ${ink}; box-shadow:10px 10px 0 ${accent}; background:#0F0D26; display:flex; align-items:center; justify-content:center; }
        .hero-img { width:100%; height:100%; object-fit:cover; animation: slowZoom 3.5s ease-out both; }
        .spark { position:absolute; top:20px; right:88px; transform-box:fill-box; transform-origin:center; animation: sparkSpin 8s linear infinite; }
        .caption-chip { background:${accent}; border:3px solid ${ink}; color:#FFF; font-family:'Montserrat',sans-serif; font-weight:900; font-size:42px; padding:12px 34px; border-radius:999px; box-shadow:6px 6px 0 ${neon}; text-align:center; }
      `,
      html: `
        <div class="photo-stage">
          <div class="photo-frame">
            <img class="hero-img" src="${photoDataUrl}" alt="" />
          </div>
          <svg class="spark" width="64" height="64" viewBox="0 0 64 64" fill="none">
            <path d="M32 4 L38 26 L60 32 L38 38 L32 60 L26 38 L4 32 L26 26 Z" fill="${neon}" stroke="${ink}" stroke-width="3"/>
          </svg>
          <div class="caption-chip">${cleanTitle}</div>
        </div>
      `,
    };
  }

  const variant = Math.abs(variantSeed) % 3;

  if (variant === 1) {
    return {
      mode,
      label: label || 'Spotlight',
      bgColor: cardBg,
      templateId: resolvedTemplate,
      headline: (label || 'Key Highlight').trim().slice(0, 44),
      subline: cleanSub || undefined,
      metricValue: spokenMetric,
      css: `
        @keyframes cardRise { 0% { opacity:0; transform:translateY(32px) scale(0.92); } 100% { opacity:1; transform:translateY(0) scale(1); } }
        @keyframes ringPulse { 0%,100% { transform:scale(1); opacity:0.9; } 50% { transform:scale(1.08); opacity:1; } }
        .card-shell { width:780px; padding:42px 46px; border-radius:40px; background:${isLightBg ? '#FFFFFF' : 'linear-gradient(145deg, #211C52 0%, #110E2B 100%)'}; border:4px solid ${ink}; box-shadow:12px 12px 0 ${accent}; display:flex; flex-direction:column; gap:20px; animation: cardRise 0.5s ease-out both; }
        .top-row { display:flex; align-items:center; gap:20px; }
        .badge-ring { transform-box:fill-box; transform-origin:center; animation: ringPulse 2.2s ease-in-out infinite; }
        .kicker { display:inline-block; background:${neon}; color:#121114; border:2px solid #17143A; font-family:'JetBrains Mono',monospace; font-weight:800; font-size:22px; padding:8px 18px; border-radius:999px; letter-spacing:0.06em; text-transform:uppercase; }
        .headline { color:${ink}; font-family:'Syne','Montserrat',sans-serif; font-weight:900; font-size:52px; line-height:1.12; }
        .subline { color:${isLightBg ? 'rgba(23,20,58,0.78)' : 'rgba(255,255,255,0.82)'}; font-family:'Inter',sans-serif; font-weight:600; font-size:30px; line-height:1.3; }
      `,
      html: `
        <div class="card-shell">
          <div class="top-row">
            <svg class="badge-ring" width="80" height="80" viewBox="0 0 80 80" fill="none">
              <circle cx="40" cy="40" r="34" fill="${accent}" stroke="${ink}" stroke-width="4"/>
              <path d="M25 41 L35 51 L56 29" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            <span class="kicker">${spokenMetric ? escapeHtml(spokenMetric) : 'KEY INSIGHT'}</span>
          </div>
          <div class="headline">${cleanTitle}</div>
          ${cleanSub ? `<div class="subline">${cleanSub}</div>` : ''}
        </div>
      `,
    };
  }

  if (variant === 2) {
    return {
      mode,
      label: label || 'Visual Focus',
      bgColor: cardBg,
      templateId: resolvedTemplate,
      headline: (label || 'Key Highlight').trim().slice(0, 44),
      subline: cleanSub || undefined,
      metricValue: spokenMetric,
      css: `
        @keyframes radarIn { 0% { opacity:0; transform:scale(0.86); } 100% { opacity:1; transform:scale(1); } }
        @keyframes orbit { 0% { transform:rotate(0deg); } 100% { transform:rotate(360deg); } }
        .focus-wrap { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:24px; width:100%; animation: radarIn 0.55s ease-out both; }
        .orbit-group { transform-box:fill-box; transform-origin:center; animation: orbit 7s linear infinite; }
        .tag-pill { background:#FFFFFF; color:#121114; border:4px solid #17143A; box-shadow:8px 8px 0 ${accent}; font-family:'Montserrat',sans-serif; font-weight:900; font-size:46px; padding:14px 36px; border-radius:26px; text-align:center; }
      `,
      html: `
        <div class="focus-wrap">
          <svg width="360" height="280" viewBox="0 0 360 280" fill="none">
            <circle cx="180" cy="140" r="110" stroke="${accent}" stroke-width="6" stroke-dasharray="14 10" opacity="0.8"/>
            <circle cx="180" cy="140" r="74" fill="#1F1A4B" stroke="${neon}" stroke-width="5"/>
            <g class="orbit-group">
              <circle cx="180" cy="30" r="12" fill="${neon}"/>
              <circle cx="180" cy="250" r="10" fill="#FF7BCA"/>
            </g>
            <path d="M180 90 L195 125 L230 140 L195 155 L180 190 L165 155 L130 140 L165 125 Z" fill="${neon}"/>
          </svg>
          <div class="tag-pill">${cleanTitle}</div>
        </div>
      `,
    };
  }

  return {
    mode,
    label: label || 'Insight',
    bgColor: cardBg,
    templateId: resolvedTemplate,
    headline: (label || 'Key Highlight').trim().slice(0, 44),
    subline: cleanSub || undefined,
    metricValue: spokenMetric,
    css: `
      @keyframes popSpring { 0% { opacity:0; transform:scale(0.84) translateY(28px); } 100% { opacity:1; transform:scale(1) translateY(0); } }
      @keyframes drawArc { 0% { stroke-dashoffset: 620; } 100% { stroke-dashoffset: 0; } }
      @keyframes barGrow { 0% { transform: scaleY(0.15); opacity:0.3; } 100% { transform: scaleY(1); opacity:1; } }
      .scene-wrap { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:24px; padding:36px; width:100%; }
      .vec-stage { animation: popSpring 0.55s cubic-bezier(0.2,0.85,0.25,1) both; }
      .ring-draw { stroke-dasharray: 620; animation: drawArc 1.1s 0.08s ease-out both; }
      .bar-1 { transform-box: fill-box; transform-origin: bottom center; animation: barGrow 0.6s 0.12s ease-out both; }
      .bar-2 { transform-box: fill-box; transform-origin: bottom center; animation: barGrow 0.65s 0.24s ease-out both; }
      .bar-3 { transform-box: fill-box; transform-origin: bottom center; animation: barGrow 0.7s 0.36s ease-out both; }
      .pill { background:${accent}; border:3px solid #17143A; box-shadow:6px 6px 0 ${neon}; color:#FFF; font-family:'Montserrat',sans-serif; font-weight:900; font-size:46px; padding:14px 36px; border-radius:24px; text-align:center; animation: popSpring 0.6s 0.16s ease-out both; }
    `,
    html: `
      <div class="scene-wrap">
        <svg class="vec-stage" width="460" height="270" viewBox="0 0 460 270" fill="none">
          <rect x="40" y="25" width="380" height="220" rx="34" fill="#1F1A4B" stroke="${ink}" stroke-width="5"/>
          <rect class="bar-1" x="115" y="135" width="48" height="75" rx="12" fill="#7FE3FF"/>
          <rect class="bar-2" x="205" y="100" width="48" height="110" rx="12" fill="${accent}"/>
          <rect class="bar-3" x="295" y="65" width="48" height="145" rx="12" fill="${neon}"/>
          <path class="ring-draw" d="M100 120 C170 115, 225 85, 345 48" stroke="${neon}" stroke-width="8" stroke-linecap="round"/>
          <circle cx="345" cy="48" r="10" fill="#FFFFFF" stroke="#17143A" stroke-width="3"/>
        </svg>
        <div class="pill">${cleanTitle}</div>
      </div>
    `,
  };
}
