import React from 'react';
import {
  AbsoluteFill,
  OffthreadVideo,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { ZingLogoMark } from '../components/ZingLogoMark';
import { PromoProject, PromoThemeId } from '../types/promo';

export interface PromoReelCompositionProps {
  promo: PromoProject;
  beforeSrcOverride?: string;
  afterSrcOverride?: string;
  mediaBaseUrl?: string;
}

function resolvePromoMediaUrl(url: string | undefined, mediaBaseUrl?: string): string | null {
  if (!url) return null;
  if (/^(https?|blob):/i.test(url)) return url;
  if (mediaBaseUrl && url.startsWith('/')) return `${mediaBaseUrl}${url}`;
  return url;
}

interface ThemePalette {
  bg: string;
  gridColor: string;
  ink: string;
  mutedInk: string;
  blobTop: string;
  blobBottom: string;
  cardShadow: string;
  accent: string;
  badgeText: string;
}

const THEME_PALETTES: Record<PromoThemeId, ThemePalette> = {
  varen_lavender: {
    bg: '#F4F2FF',
    gridColor: 'rgba(85, 70, 255, 0.09)',
    ink: '#17143A',
    mutedInk: 'rgba(23, 20, 58, 0.72)',
    blobTop: '#BFFF0A',
    blobBottom: '#FF7BCA',
    cardShadow: '#5546FF',
    accent: '#BFFF0A',
    badgeText: '#17143A',
  },
  varen_electric: {
    bg: '#5546FF',
    gridColor: 'rgba(255, 255, 255, 0.16)',
    ink: '#FFFFFF',
    mutedInk: 'rgba(255, 255, 255, 0.85)',
    blobTop: '#BFFF0A',
    blobBottom: '#7FE3FF',
    cardShadow: '#17143A',
    accent: '#BFFF0A',
    badgeText: '#17143A',
  },
  varen_ink_neon: {
    bg: '#17143A',
    gridColor: 'rgba(127, 227, 255, 0.12)',
    ink: '#FFFFFF',
    mutedInk: 'rgba(255, 255, 255, 0.78)',
    blobTop: '#5546FF',
    blobBottom: '#BFFF0A',
    cardShadow: '#BFFF0A',
    accent: '#BFFF0A',
    badgeText: '#17143A',
  },
};

const ZingStarburstSvg: React.FC<{ color?: string; size?: number; spinDeg?: number }> = ({
  color = '#BFFF0A',
  size = 54,
  spinDeg = 0,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 200 200"
    fill="none"
    style={{ transform: `rotate(${spinDeg}deg)` }}
  >
    <g fill={color} stroke="#17143A" strokeWidth="8">
      <rect x="82" y="10" width="36" height="180" rx="18" />
      <rect x="82" y="10" width="36" height="180" rx="18" transform="rotate(45 100 100)" />
      <rect x="82" y="10" width="36" height="180" rx="18" transform="rotate(90 100 100)" />
      <rect x="82" y="10" width="36" height="180" rx="18" transform="rotate(135 100 100)" />
    </g>
  </svg>
);

const PlaceholderClipView: React.FC<{ title: string; dark?: boolean; badge: string }> = ({
  title,
  dark = false,
  badge,
}) => (
  <div
    style={{
      width: '100%',
      height: '100%',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '32px',
      textAlign: 'center',
      background: dark
        ? 'linear-gradient(155deg, #272162 0%, #17143A 100%)'
        : 'linear-gradient(155deg, #E3DEFF 0%, #C9C4FF 100%)',
      color: dark ? '#FFFFFF' : '#17143A',
    }}
  >
    <div
      style={{
        fontFamily: "'Bricolage Grotesque', 'Inter', sans-serif",
        fontSize: '20px',
        fontWeight: 800,
        textTransform: 'uppercase',
        letterSpacing: '0.08em',
        padding: '8px 20px',
        borderRadius: '999px',
        backgroundColor: '#BFFF0A',
        color: '#17143A',
        border: '2px solid #17143A',
        marginBottom: '18px',
      }}
    >
      {badge}
    </div>
    <div
      style={{
        fontFamily: "'Anton', sans-serif",
        fontSize: '42px',
        lineHeight: 1.02,
        textTransform: 'uppercase',
      }}
    >
      {title}
    </div>
  </div>
);

export const PromoReelComposition: React.FC<PromoReelCompositionProps> = ({
  promo,
  beforeSrcOverride,
  afterSrcOverride,
  mediaBaseUrl,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const pal = THEME_PALETTES[promo.themeId] || THEME_PALETTES.varen_lavender;
  const beforeUrl = resolvePromoMediaUrl(beforeSrcOverride || promo.beforeVideoUrl, mediaBaseUrl);
  const afterUrl = resolvePromoMediaUrl(afterSrcOverride || promo.afterVideoUrl, mediaBaseUrl);

  const spinDeg = (frame / fps) * 28;
  const floatY = Math.sin((frame / fps) * 2.1) * 10;

  const beforeEnter = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 130, mass: 0.8 },
  });
  const afterEnter = spring({
    frame: Math.max(0, frame - 4),
    fps,
    config: { damping: 14, stiffness: 140, mass: 0.85 },
  });

  const isSideBySide = promo.layoutId === 'side_by_side';
  const isWipe = promo.layoutId === 'before_to_after_wipe';

  // Animated 4.5s loop wipe slider when wipe mode selected
  const cycleFrames = fps * 5;
  const wipeProgress = ((frame % cycleFrames) / cycleFrames) * 100;
  const wipeSplitPct = 50 + Math.sin((wipeProgress / 100) * Math.PI * 2) * 38;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: pal.bg,
        overflow: 'hidden',
      }}
    >
      {/* Blueprint UI/UX Grid Background */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          backgroundImage: `linear-gradient(to right, ${pal.gridColor} 1.5px, transparent 1.5px), linear-gradient(to bottom, ${pal.gridColor} 1.5px, transparent 1.5px)`,
          backgroundSize: '64px 64px',
        }}
      />

      {/* Top-Left Organic VAREN Blob (matching reference motif in ZingAI palette) */}
      <svg
        viewBox="0 0 360 360"
        style={{
          position: 'absolute',
          top: -90 + floatY * 0.5,
          left: -95,
          width: 390,
          height: 390,
          pointerEvents: 'none',
        }}
      >
        <path
          d="M52,32 C145,-18 295,12 318,125 C340,235 232,322 128,312 C25,302 -20,165 52,32 Z"
          fill={pal.blobTop}
          stroke="#17143A"
          strokeWidth="6"
        />
      </svg>

      {/* Bottom-Right Organic VAREN Blob */}
      <svg
        viewBox="0 0 360 360"
        style={{
          position: 'absolute',
          bottom: -95 - floatY * 0.5,
          right: -90,
          width: 410,
          height: 410,
          pointerEvents: 'none',
        }}
      >
        <path
          d="M72,48 C175,-6 322,42 332,162 C342,272 228,342 124,316 C20,290 6,162 72,48 Z"
          fill={pal.blobBottom}
          stroke="#17143A"
          strokeWidth="6"
        />
      </svg>

      {/* Subtle Decorative VAREN Dashed Transform Frame (Top-Right) */}
      <div
        style={{
          position: 'absolute',
          top: 90,
          right: 54,
          width: 150,
          height: 76,
          borderRadius: 16,
          border: `3px dashed ${pal.accent}`,
          opacity: 0.72,
          transform: `translateY(${floatY * 0.4}px)`,
        }}
      />

      {/* Top Marketing Hook Pill */}
      {promo.topHookText && (
        <div
          style={{
            position: 'absolute',
            top: 96,
            left: 60,
            right: 60,
            display: 'flex',
            justifyContent: 'center',
            zIndex: 30,
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '14px',
              borderRadius: '999px',
              border: '3px solid #17143A',
              backgroundColor: '#FFFFFF',
              color: '#17143A',
              padding: '12px 28px',
              boxShadow: '5px 5px 0px #17143A',
              fontFamily: "'Bricolage Grotesque', 'Inter', sans-serif",
              fontWeight: 800,
              fontSize: '26px',
              letterSpacing: '0.02em',
              textTransform: 'uppercase',
            }}
          >
            <ZingStarburstSvg color="#BFFF0A" size={30} spinDeg={spinDeg} />
            <span>{promo.topHookText}</span>
          </div>
        </div>
      )}

      {/* ================= LAYOUT 1: LAYERED DUET (MATCHING REFERENCE MP4 EXACTLY!) ================= */}
      {promo.layoutId === 'layered_duet' && (
        <>
          {/* BEFORE Small Card (Background-Left) */}
          <div
            style={{
              position: 'absolute',
              left: 48,
              top: 470,
              width: 392,
              zIndex: 10,
              opacity: beforeEnter,
              transform: `translateX(${interpolate(beforeEnter, [0, 1], [-80, 0])}px)`,
            }}
          >
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '12px',
                marginBottom: '14px',
                marginLeft: '10px',
              }}
            >
              <span
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: '999px',
                  backgroundColor: '#FF5A3C',
                  border: '2.5px solid #17143A',
                  display: 'inline-block',
                }}
              />
              <span
                style={{
                  fontFamily: "'Bricolage Grotesque', 'Inter', sans-serif",
                  fontWeight: 800,
                  fontSize: '42px',
                  letterSpacing: '-0.03em',
                  color: pal.ink,
                }}
              >
                {promo.beforeLabel || 'Before'}
              </span>
            </div>

            <div
              style={{
                width: '392px',
                height: '696px',
                borderRadius: '28px',
                overflow: 'hidden',
                border: '3px solid #17143A',
                boxShadow: '0 22px 48px rgba(23, 20, 58, 0.25)',
                backgroundColor: '#121114',
              }}
            >
              {beforeUrl ? (
                <OffthreadVideo
                  src={beforeUrl}
                  muted
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <PlaceholderClipView title="Upload Raw Video" badge="Before Take" />
              )}
            </div>
          </div>

          {/* AFTER Large Hero Foreground Card (Right Overlapping) */}
          <div
            style={{
              position: 'absolute',
              left: 396,
              top: 280,
              width: 632,
              zIndex: 18,
              opacity: afterEnter,
              transform: `scale(${interpolate(afterEnter, [0, 1], [0.9, 1])}) translateY(${interpolate(
                afterEnter,
                [0, 1],
                [50, 0]
              )}px)`,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '16px',
                paddingLeft: '14px',
                paddingRight: '8px',
              }}
            >
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '14px' }}>
                <span
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: '999px',
                    backgroundColor: '#BFFF0A',
                    border: '2.5px solid #17143A',
                    display: 'inline-block',
                  }}
                />
                <span
                  style={{
                    fontFamily: "'Bricolage Grotesque', 'Inter', sans-serif",
                    fontWeight: 800,
                    fontSize: '56px',
                    letterSpacing: '-0.03em',
                    color: pal.ink,
                    lineHeight: 1,
                  }}
                >
                  {promo.afterLabel || 'After'}
                </span>
              </div>

              <span
                style={{
                  borderRadius: '999px',
                  border: '2.5px solid #17143A',
                  backgroundColor: '#BFFF0A',
                  color: '#17143A',
                  padding: '8px 18px',
                  fontFamily: "'Bricolage Grotesque', sans-serif",
                  fontWeight: 800,
                  fontSize: '20px',
                  boxShadow: '3px 3px 0px #17143A',
                }}
              >
                ★ Made with {promo.watermarkBrand || 'ZingAI'}
              </span>
            </div>

            <div
              style={{
                position: 'relative',
                width: '632px',
                height: '1124px',
                borderRadius: '34px',
                overflow: 'hidden',
                border: '4px solid #17143A',
                boxShadow: `12px 14px 0px ${pal.cardShadow}, 0 28px 60px rgba(23, 20, 58, 0.34)`,
                backgroundColor: '#0A0A0C',
              }}
            >
              {afterUrl ? (
                <OffthreadVideo
                  src={afterUrl}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <PlaceholderClipView title="Upload Edited ZingAI Reel" dark badge="After Result" />
              )}

              {/* Optional ZingAI In-Frame Watermark Tag */}
              {promo.showCornerWatermark && (
                <div
                  style={{
                    position: 'absolute',
                    top: 22,
                    right: 22,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    borderRadius: '999px',
                    backgroundColor: 'rgba(23, 20, 58, 0.85)',
                    border: '2px solid #BFFF0A',
                    padding: '6px 14px',
                    color: '#FFFFFF',
                    fontFamily: "'Anton', sans-serif",
                    fontSize: '20px',
                    letterSpacing: '0.06em',
                  }}
                >
                  <ZingLogoMark size={26} />
                  <span>{promo.watermarkBrand || 'ZingAI'}</span>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* ================= LAYOUT 2: SIDE BY SIDE DUET ================= */}
      {isSideBySide && (
        <div
          style={{
            position: 'absolute',
            top: 290,
            left: 44,
            right: 44,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '28px',
            zIndex: 16,
          }}
        >
          {[
            { label: promo.beforeLabel || 'Before', url: beforeUrl, muted: true, isAfter: false },
            { label: promo.afterLabel || 'After', url: afterUrl, muted: false, isAfter: true },
          ].map((col) => (
            <div key={col.label} style={{ width: '482px' }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '10px',
                  marginBottom: '16px',
                }}
              >
                <span
                  style={{
                    borderRadius: '999px',
                    border: '2.5px solid #17143A',
                    backgroundColor: col.isAfter ? '#BFFF0A' : '#FFFFFF',
                    color: '#17143A',
                    padding: '8px 26px',
                    fontFamily: "'Anton', sans-serif",
                    fontSize: '32px',
                    letterSpacing: '0.04em',
                    boxShadow: '4px 4px 0px #17143A',
                  }}
                >
                  {col.isAfter ? `★ ${col.label} (${promo.watermarkBrand})` : col.label}
                </span>
              </div>
              <div
                style={{
                  width: '482px',
                  height: '856px',
                  borderRadius: '30px',
                  overflow: 'hidden',
                  border: col.isAfter ? '4px solid #17143A' : '3px solid #17143A',
                  boxShadow: col.isAfter
                    ? `10px 10px 0px ${pal.cardShadow}`
                    : '0 16px 36px rgba(23,20,58,0.22)',
                  backgroundColor: '#121114',
                }}
              >
                {col.url ? (
                  <OffthreadVideo
                    src={col.url}
                    muted={col.muted}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <PlaceholderClipView
                    title={col.isAfter ? 'Edited Output' : 'Raw Input'}
                    dark={col.isAfter}
                    badge={col.label}
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ================= LAYOUT 3: BEFORE -> AFTER WIPE REVEAL ================= */}
      {isWipe && (
        <div
          style={{
            position: 'absolute',
            top: 230,
            left: '50%',
            transform: 'translateX(-50%)',
            width: '740px',
            height: '1315px',
            borderRadius: '40px',
            overflow: 'hidden',
            border: '5px solid #17143A',
            boxShadow: `14px 14px 0px ${pal.cardShadow}`,
            backgroundColor: '#121114',
            zIndex: 18,
          }}
        >
          {/* Underlying Edited Video */}
          {afterUrl ? (
            <OffthreadVideo
              src={afterUrl}
              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          ) : (
            <PlaceholderClipView title="ZingAI Edited" dark badge="After" />
          )}

          {/* Top Clipped Before Video Layer */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              clipPath: `inset(0 ${100 - wipeSplitPct}% 0 0)`,
            }}
          >
            {beforeUrl ? (
              <OffthreadVideo
                src={beforeUrl}
                muted
                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
              />
            ) : (
              <PlaceholderClipView title="Raw Footage" badge="Before" />
            )}
          </div>

          {/* Glowing Laser Divider Bar */}
          <div
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: `${wipeSplitPct}%`,
              width: '8px',
              backgroundColor: '#BFFF0A',
              boxShadow: '0 0 24px #BFFF0A',
              transform: 'translateX(-50%)',
              zIndex: 25,
            }}
          />

          <div
            style={{
              position: 'absolute',
              top: 26,
              left: 26,
              borderRadius: '999px',
              backgroundColor: '#FF5A3C',
              color: '#FFFFFF',
              padding: '8px 20px',
              fontFamily: "'Anton', sans-serif",
              fontSize: '26px',
              border: '2px solid #17143A',
            }}
          >
            {promo.beforeLabel}
          </div>
          <div
            style={{
              position: 'absolute',
              top: 26,
              right: 26,
              borderRadius: '999px',
              backgroundColor: '#BFFF0A',
              color: '#17143A',
              padding: '8px 20px',
              fontFamily: "'Anton', sans-serif",
              fontSize: '26px',
              border: '2px solid #17143A',
            }}
          >
            {promo.afterLabel} • {promo.watermarkBrand}
          </div>
        </div>
      )}

      {/* ================= BOTTOM ZINGAI WATERMARK & BRAND FOOTER TEMPLATE ================= */}
      <div
        style={{
          position: 'absolute',
          bottom: 105,
          left: 0,
          right: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '14px',
          zIndex: 30,
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '16px',
            borderRadius: '999px',
            border: '3px solid #17143A',
            backgroundColor: '#17143A',
            padding: '14px 36px',
            boxShadow: `6px 6px 0px ${pal.accent}`,
          }}
        >
          <ZingLogoMark size={48} />
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '12px' }}>
            <span
              style={{
                fontFamily: "'Anton', sans-serif",
                fontSize: '46px',
                lineHeight: 1,
                color: '#FFFFFF',
                letterSpacing: '0.03em',
              }}
            >
              ZING<span style={{ color: '#BFFF0A' }}>AI</span>
            </span>
            {promo.watermarkHandle && (
              <span
                style={{
                  fontFamily: "'Bricolage Grotesque', 'Inter', sans-serif",
                  fontWeight: 700,
                  fontSize: '26px',
                  color: '#C9C4FF',
                }}
              >
                {promo.watermarkHandle}
              </span>
            )}
          </div>
        </div>

        {promo.ctaTagline && (
          <span
            style={{
              fontFamily: "'Bricolage Grotesque', 'Inter', sans-serif",
              fontWeight: 800,
              fontSize: '23px',
              letterSpacing: '0.04em',
              color: pal.ink,
              textTransform: 'uppercase',
            }}
          >
            {promo.ctaTagline}
          </span>
        )}
      </div>
    </AbsoluteFill>
  );
};
