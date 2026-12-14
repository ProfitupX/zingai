import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { CardIconType } from '../../types/timeline';

interface IconFeatureProps {
  icon?: CardIconType;
}

export const IconFeature: React.FC<IconFeatureProps> = ({ icon = 'document_search' }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const bounce = spring({
    frame,
    fps,
    config: { damping: 12, stiffness: 170, mass: 0.7 },
  });

  const scale = interpolate(bounce, [0, 1], [0.55, 1]);
  const floatY = Math.sin(frame / 10) * 4;

  const renderSvg = () => {
    switch (icon) {
      case 'document_search':
        return (
          <svg width="180" height="180" viewBox="0 0 180 180" fill="none">
            {/* Document sheet */}
            <rect x="34" y="20" width="90" height="120" rx="8" fill="#E5E7EB" />
            <rect x="34" y="20" width="90" height="120" rx="8" stroke="#D1D5DB" strokeWidth="2" />
            <rect x="48" y="42" width="46" height="7" rx="3.5" fill="#9CA3AF" />
            <rect x="48" y="58" width="62" height="6" rx="3" fill="#B0B7C3" />
            <rect x="48" y="72" width="54" height="6" rx="3" fill="#B0B7C3" />
            <rect x="48" y="86" width="62" height="6" rx="3" fill="#B0B7C3" />
            <rect x="48" y="100" width="40" height="6" rx="3" fill="#B0B7C3" />
            {/* Amber Magnifying Glass */}
            <circle cx="114" cy="84" r="32" fill="#FEF3C7" fillOpacity="0.65" stroke="#F59E0B" strokeWidth="11" />
            <line
              x1="136"
              y1="108"
              x2="160"
              y2="136"
              stroke="#D97706"
              strokeWidth="12"
              strokeLinecap="round"
            />
          </svg>
        );
      case 'rocket':
        return (
          <svg width="160" height="160" viewBox="0 0 160 160" fill="none">
            <path
              d="M80 18C104 42 114 74 106 108H54C46 74 56 42 80 18Z"
              fill="#E11D25"
            />
            <circle cx="80" cy="64" r="14" fill="#F4F4F4" />
            <path d="M54 88L32 108L54 108V88Z" fill="#9E0B0F" />
            <path d="M106 88L128 108L106 108V88Z" fill="#9E0B0F" />
            <path d="M68 112H92L80 142L68 112Z" fill="#F59E0B" />
          </svg>
        );
      case 'trending_up':
        return (
          <svg width="170" height="150" viewBox="0 0 170 150" fill="none">
            <rect x="20" y="20" width="130" height="110" rx="14" fill="#EAEAEA" />
            <path
              d="M36 104L68 74L92 90L132 46"
              stroke="#E11D25"
              strokeWidth="11"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M110 46H132V68"
              stroke="#E11D25"
              strokeWidth="11"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        );
      case 'mic':
        return (
          <svg width="150" height="160" viewBox="0 0 150 160" fill="none">
            <rect x="52" y="22" width="46" height="74" rx="23" fill="#1F2937" />
            <path
              d="M36 72C36 93.5 53.5 111 75 111C96.5 111 114 93.5 114 72"
              stroke="#E11D25"
              strokeWidth="9"
              strokeLinecap="round"
            />
            <line x1="75" y1="111" x2="75" y2="138" stroke="#1F2937" strokeWidth="9" strokeLinecap="round" />
            <line x1="52" y1="138" x2="98" y2="138" stroke="#1F2937" strokeWidth="9" strokeLinecap="round" />
          </svg>
        );
      case 'clock':
        return (
          <svg width="160" height="160" viewBox="0 0 160 160" fill="none">
            <circle cx="80" cy="80" r="56" fill="#FFFFFF" stroke="#141414" strokeWidth="10" />
            <line x1="80" y1="80" x2="80" y2="46" stroke="#E11D25" strokeWidth="9" strokeLinecap="round" />
            <line x1="80" y1="80" x2="108" y2="92" stroke="#141414" strokeWidth="9" strokeLinecap="round" />
            <circle cx="80" cy="80" r="7" fill="#E11D25" />
          </svg>
        );
      case 'lightbulb':
        return (
          <svg width="160" height="160" viewBox="0 0 160 160" fill="none">
            <path
              d="M80 24C55 24 38 43 38 66C38 82 48 94 58 104C62 108 64 114 64 120H96C96 114 98 108 102 104C112 94 122 82 122 66C122 43 105 24 80 24Z"
              fill="#FBBF24"
            />
            <rect x="64" y="124" width="32" height="10" rx="4" fill="#374151" />
            <rect x="68" y="137" width="24" height="8" rx="4" fill="#6B7280" />
          </svg>
        );
      case 'fire':
        return (
          <svg width="150" height="160" viewBox="0 0 150 160" fill="none">
            <path
              d="M82 18C84 44 116 62 116 96C116 122 97 140 74 140C50 140 34 121 34 96C34 74 48 56 62 44C60 58 66 68 74 72C70 52 72 34 82 18Z"
              fill="#E11D25"
            />
            <path
              d="M76 74C88 86 94 98 94 112C94 125 85 134 74 134C63 134 55 125 55 112C55 98 63 86 76 74Z"
              fill="#FBBF24"
            />
          </svg>
        );
      case 'sparkles':
      default:
        return (
          <svg width="160" height="160" viewBox="0 0 160 160" fill="none">
            <path
              d="M80 20L93 67L140 80L93 93L80 140L67 93L20 80L67 67L80 20Z"
              fill="#E11D25"
            />
            <path
              d="M126 24L131 41L148 46L131 51L126 68L121 51L104 46L121 41L126 24Z"
              fill="#F59E0B"
            />
          </svg>
        );
    }
  };

  return (
    <div
      style={{
        transform: `scale(${scale}) translateY(${floatY}px)`,
        marginBottom: '12px',
        filter: 'drop-shadow(0 18px 24px rgba(0, 0, 0, 0.16))',
      }}
    >
      {renderSvg()}
    </div>
  );
};
