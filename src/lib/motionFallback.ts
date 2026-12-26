import { RuntimeMotionCode, StyleDNA } from '../types/timeline.js';

function escapeHtml(text: string): string {
  return (text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates crisp, theme-matched animated HTML/SVG fallback motion cards so a timeline beat
 * never renders blank even if an external AI motion API call is rate-limited or offline.
 */
export function buildStyledVectorFallback(params: {
  label: string;
  spokenText?: string;
  mode?: 'fullscreen' | 'split_pip' | 'overlay';
  style: StyleDNA;
  variantSeed?: number;
  photoDataUrl?: string | null;
}): RuntimeMotionCode {
  const {
    label,
    spokenText,
    mode = 'split_pip',
    style,
    variantSeed = 0,
    photoDataUrl,
  } = params;

  const cleanTitle = escapeHtml((label || 'Key Highlight').trim().slice(0, 46));
  const cleanSub = escapeHtml(
    (spokenText || cleanTitle).trim().replace(/\s+/g, ' ').slice(0, 64)
  );
  const accent = style.primaryAccent || '#5546FF';
  const neon = style.secondaryAccent || '#BFFF0A';
  const cardBg =
    style.cardBgColor && !/^#(?:F|E|D)[0-9A-F]{5}$/i.test(style.cardBgColor.trim())
      ? style.cardBgColor
      : '#17143A';

  if (photoDataUrl && photoDataUrl.startsWith('data:image/')) {
    return {
      mode,
      label: label || 'Visual Highlight',
      bgColor: cardBg,
      css: `
        @keyframes photoCardIn { 0% { opacity:0; transform:scale(0.9) translateY(24px); } 100% { opacity:1; transform:scale(1) translateY(0); } }
        @keyframes slowZoom { 0% { transform:scale(1); } 100% { transform:scale(1.06); } }
        .photo-stage { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:24px; padding:42px; width:100%; animation: photoCardIn 0.55s cubic-bezier(0.2,0.85,0.25,1) both; }
        .photo-frame { width:620px; height:420px; border-radius:36px; overflow:hidden; border:5px solid ${neon}; box-shadow:0 24px 60px rgba(0,0,0,0.45), 10px 10px 0 ${accent}; background:#0F0D26; display:flex; align-items:center; justify-content:center; }
        .hero-img { width:100%; height:100%; object-fit:cover; animation: slowZoom 3.5s ease-out both; }
        .caption-chip { background:${accent}; border:3px solid ${neon}; color:#FFF; font-family:'Montserrat',sans-serif; font-weight:900; font-size:44px; padding:14px 36px; border-radius:999px; box-shadow:0 12px 30px rgba(0,0,0,0.35); text-align:center; }
      `,
      html: `
        <div class="photo-stage">
          <div class="photo-frame">
            <img class="hero-img" src="${photoDataUrl}" alt="" />
          </div>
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
      css: `
        @keyframes cardRise { 0% { opacity:0; transform:translateY(32px) scale(0.92); } 100% { opacity:1; transform:translateY(0) scale(1); } }
        @keyframes ringPulse { 0%,100% { transform:scale(1); opacity:0.85; } 50% { transform:scale(1.08); opacity:1; } }
        .card-shell { width:760px; padding:44px 48px; border-radius:42px; background:linear-gradient(145deg, #1E1A48 0%, #110E2B 100%); border:4px solid ${neon}; box-shadow:12px 12px 0 ${accent}; display:flex; flex-direction:column; gap:24px; animation: cardRise 0.5s ease-out both; }
        .top-row { display:flex; align-items:center; gap:22px; }
        .badge-ring { transform-box:fill-box; transform-origin:center; animation: ringPulse 2.4s ease-in-out infinite; }
        .kicker { display:inline-block; background:${neon}; color:#121114; font-family:'JetBrains Mono',monospace; font-weight:800; font-size:24px; padding:8px 18px; border-radius:999px; letter-spacing:0.06em; text-transform:uppercase; }
        .headline { color:#FFFFFF; font-family:'Syne','Montserrat',sans-serif; font-weight:800; font-size:56px; line-height:1.12; }
        .subline { color:rgba(255,255,255,0.78); font-family:'Inter',sans-serif; font-weight:500; font-size:32px; line-height:1.3; }
      `,
      html: `
        <div class="card-shell">
          <div class="top-row">
            <svg class="badge-ring" width="84" height="84" viewBox="0 0 84 84" fill="none">
              <circle cx="42" cy="42" r="36" fill="${accent}" stroke="${neon}" stroke-width="4"/>
              <path d="M27 43 L37 53 L58 31" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
            <span class="kicker">Key Point</span>
          </div>
          <div class="headline">${cleanTitle}</div>
          <div class="subline">${cleanSub}</div>
        </div>
      `,
    };
  }

  if (variant === 2) {
    return {
      mode,
      label: label || 'Visual Focus',
      bgColor: cardBg,
      css: `
        @keyframes radarIn { 0% { opacity:0; transform:scale(0.86); } 100% { opacity:1; transform:scale(1); } }
        @keyframes orbit { 0% { transform:rotate(0deg); } 100% { transform:rotate(360deg); } }
        .focus-wrap { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:26px; width:100%; animation: radarIn 0.55s ease-out both; }
        .orbit-group { transform-box:fill-box; transform-origin:center; animation: orbit 7s linear infinite; }
        .tag-pill { background:#FFFFFF; color:#121114; border:4px solid ${accent}; box-shadow:8px 8px 0 ${neon}; font-family:'Montserrat',sans-serif; font-weight:900; font-size:48px; padding:16px 38px; border-radius:26px; text-align:center; }
      `,
      html: `
        <div class="focus-wrap">
          <svg width="380" height="300" viewBox="0 0 380 300" fill="none">
            <circle cx="190" cy="150" r="118" stroke="${accent}" stroke-width="6" stroke-dasharray="14 10" opacity="0.7"/>
            <circle cx="190" cy="150" r="78" fill="#1F1A4B" stroke="${neon}" stroke-width="5"/>
            <g class="orbit-group">
              <circle cx="190" cy="32" r="12" fill="${neon}"/>
              <circle cx="190" cy="268" r="10" fill="#FF7BCA"/>
            </g>
            <path d="M190 98 L206 134 L244 150 L206 166 L190 202 L174 166 L136 150 L174 134 Z" fill="${neon}"/>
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
      .pill { background:${accent}; border:3px solid #17143A; box-shadow:6px 6px 0 ${neon}; color:#FFF; font-family:'Montserrat',sans-serif; font-weight:900; font-size:50px; padding:16px 38px; border-radius:24px; text-align:center; animation: popSpring 0.6s 0.16s ease-out both; }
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
        <div class="pill">${cleanTitle}</div>
      </div>
    `,
  };
}
