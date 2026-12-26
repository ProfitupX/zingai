import React from 'react';

interface ZingLogoMarkProps {
  size?: number;
  className?: string;
}

/**
 * Clean boxless transparent ZingAI emblem:
 * faceted cyan-violet-pink Play Prism + high-contrast luxury editorial Z + cyan AI Spark.
 */
export const LUXURY_Z_PATH =
  'M74 96 C78 72 95 62 126 62 H164 C168 62 170 66 167 70 L95 164 H136 C152 164 162 156 167 138 C168 134 173 135 173 140 C171 168 154 182 126 182 H68 C64 182 62 178 65 174 L137 78 H100 C88 78 82 84 79 97 C78 101 73 100 74 96 Z';

export const PLAY_PRISM_PATH =
  'M34 40 C34 26.5 48.8 18.2 60.2 25.1 L204 111.8 C215 118.4 215 134.4 204 141.0 L60.2 216.9 C48.8 223.2 34 214.9 34 201.4 V40 Z';

export const AI_SPARK_PATH =
  'M192 24 L198.2 42.8 L217 49 L198.2 55.2 L192 74 L185.8 55.2 L167 49 L185.8 42.8 L192 24 Z';

export const ZingLogoMark: React.FC<ZingLogoMarkProps> = ({
  size = 40,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 240 240"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-label="ZingAI Logo"
  >
    <defs>
      <linearGradient id="zingPrismGrad" x1="34" y1="24" x2="210" y2="216" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#7FE3FF" />
        <stop offset="42%" stopColor="#5546FF" />
        <stop offset="100%" stopColor="#FF7BCA" />
      </linearGradient>
      <linearGradient id="zingLuxZGrad" x1="65" y1="62" x2="173" y2="182" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#F2FF9E" />
        <stop offset="45%" stopColor="#BFFF0A" />
        <stop offset="100%" stopColor="#7CEB00" />
      </linearGradient>
    </defs>

    {/* Faceted Play Prism */}
    <path
      d={PLAY_PRISM_PATH}
      fill="url(#zingPrismGrad)"
      stroke="#17143A"
      strokeWidth="6"
      strokeLinejoin="round"
    />

    {/* Subtle Prism Glass Bevel Sheen */}
    <path
      d="M46 42 C46 37 52 34 56 36 L146 90 C108 86 68 92 46 112 V42 Z"
      fill="#FFFFFF"
      opacity="0.16"
    />

    {/* High-Contrast Luxury Editorial Z */}
    <path
      d={LUXURY_Z_PATH}
      fill="url(#zingLuxZGrad)"
      stroke="#17143A"
      strokeWidth="6"
      strokeLinejoin="round"
    />

    {/* Specular Top Edge Highlight on Luxury Z */}
    <path
      d="M84 70 C92 66 105 66 124 66 H154"
      stroke="#FFFFFF"
      strokeWidth="3"
      strokeLinecap="round"
      opacity="0.72"
    />

    {/* 4-Point AI Spark Flare */}
    <path
      d={AI_SPARK_PATH}
      fill="#7FE3FF"
      stroke="#17143A"
      strokeWidth="4.5"
      strokeLinejoin="round"
    />
  </svg>
);

export function buildZingIconSvgString(): string {
  return `<svg width="1024" height="1024" viewBox="0 0 240 240" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="zingPrismGrad" x1="34" y1="24" x2="210" y2="216" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#7FE3FF"/>
      <stop offset="42%" stop-color="#5546FF"/>
      <stop offset="100%" stop-color="#FF7BCA"/>
    </linearGradient>
    <linearGradient id="zingLuxZGrad" x1="65" y1="62" x2="173" y2="182" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#F2FF9E"/>
      <stop offset="45%" stop-color="#BFFF0A"/>
      <stop offset="100%" stop-color="#7CEB00"/>
    </linearGradient>
  </defs>
  <path d="${PLAY_PRISM_PATH}" fill="url(#zingPrismGrad)" stroke="#17143A" stroke-width="6" stroke-linejoin="round"/>
  <path d="M46 42 C46 37 52 34 56 36 L146 90 C108 86 68 92 46 112 V42 Z" fill="#FFFFFF" opacity="0.16"/>
  <path d="${LUXURY_Z_PATH}" fill="url(#zingLuxZGrad)" stroke="#17143A" stroke-width="6" stroke-linejoin="round"/>
  <path d="M84 70 C92 66 105 66 124 66 H154" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" opacity="0.72"/>
  <path d="${AI_SPARK_PATH}" fill="#7FE3FF" stroke="#17143A" stroke-width="4.5" stroke-linejoin="round"/>
</svg>`;
}
