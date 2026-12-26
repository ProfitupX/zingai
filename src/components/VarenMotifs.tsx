import React from 'react';
import { ArrowRight } from 'lucide-react';
import { ZingLogoMark } from './ZingLogoMark';

interface MotifProps {
  className?: string;
  color?: string;
  strokeColor?: string;
  strokeWidth?: number;
}

/** 8-arm rounded pill starburst signature logo mark */
export const VarenBurstIcon: React.FC<MotifProps & { spin?: boolean }> = ({
  className = 'w-7 h-7',
  color = '#BFFF0A',
  strokeColor = '#17143A',
  strokeWidth = 0,
  spin = false,
}) => (
  <svg
    viewBox="0 0 200 200"
    fill="none"
    aria-hidden="true"
    className={`${spin ? 'animate-varen-spin' : ''} ${className}`}
  >
    <g
      fill={color}
      stroke={strokeWidth > 0 ? strokeColor : 'none'}
      strokeWidth={strokeWidth}
    >
      <rect x="82" y="10" width="36" height="180" rx="18" />
      <rect x="82" y="10" width="36" height="180" rx="18" transform="rotate(45 100 100)" />
      <rect x="82" y="10" width="36" height="180" rx="18" transform="rotate(90 100 100)" />
      <rect x="82" y="10" width="36" height="180" rx="18" transform="rotate(135 100 100)" />
    </g>
  </svg>
);

/** 4-point concave sparkle star sticker */
export const VarenSparkle: React.FC<MotifProps> = ({
  className = 'w-8 h-8',
  color = '#BFFF0A',
  strokeColor = '#17143A',
  strokeWidth = 4,
}) => (
  <svg viewBox="0 0 200 200" fill="none" aria-hidden="true" className={className}>
    <path
      d="M100 6 Q116 84 194 100 Q116 116 100 194 Q84 116 6 100 Q84 84 100 6 Z"
      fill={color}
      stroke={strokeWidth > 0 ? strokeColor : 'none'}
      strokeWidth={strokeWidth}
      strokeLinejoin="round"
    />
  </svg>
);

/** 12-point seal badge with centered custom text */
export const VarenScallopBadge: React.FC<{
  label?: string;
  sublabel?: string;
  bgColor?: string;
  textColor?: string;
  className?: string;
}> = ({
  label = 'AI',
  sublabel = 'CLONE',
  bgColor = '#BFFF0A',
  textColor = '#17143A',
  className = 'w-20 h-20',
}) => (
  <div className={`relative inline-flex items-center justify-center select-none ${className}`}>
    <svg viewBox="0 0 200 200" fill="none" aria-hidden="true" className="w-full h-full drop-shadow-[3px_3px_0px_#17143A]">
      <path
        d="M100 6 L117 28 L143 18 L148 45 L176 47 L169 73 L194 87 L177 109 L192 133 L167 146 L171 174 L143 174 L134 199 L109 187 L89 200 L72 178 L45 186 L40 158 L13 155 L21 128 L2 111 L20 90 L7 65 L32 54 L30 26 L58 28 L70 3 L93 17 Z"
        fill={bgColor}
        stroke="#17143A"
        strokeWidth="5"
        strokeLinejoin="round"
      />
    </svg>
    <div
      className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none -rotate-6"
      style={{ color: textColor }}
    >
      <span className="font-varen-display text-lg sm:text-xl tracking-tight">{label}</span>
      {sublabel && <span className="font-varen-sans text-[9px] font-extrabold uppercase tracking-wider">{sublabel}</span>}
    </div>
  </div>
);

/** Curved SVG section wave divider matching the VAREN aesthetic */
export const VarenWaveDivider: React.FC<{
  fill?: string;
  bg?: string;
  flip?: boolean;
  className?: string;
}> = ({ fill = '#F4F2FF', bg = '#5546FF', flip = false, className = '' }) => (
  <div
    className={`w-full overflow-hidden leading-none select-none pointer-events-none ${flip ? 'rotate-180' : ''} ${className}`}
    style={{ backgroundColor: bg }}
  >
    <svg viewBox="0 0 1440 110" preserveAspectRatio="none" className="block w-full h-10 sm:h-16 md:h-20">
      <path
        d="M0 44 C260 112 560 112 860 56 C1120 8 1310 12 1440 48 L1440 110 L0 110 Z"
        fill={fill}
      />
    </svg>
  </div>
);

/** Architectural blueprint grid + bezier/pen/swatch graphics behind the Hero */
export const VarenHeroBlueprintBg: React.FC = () => (
  <div className="pointer-events-none absolute inset-0 overflow-hidden select-none">
    {/* Subtle technical grid */}
    <div
      className="absolute inset-0 opacity-20"
      style={{
        backgroundImage:
          'linear-gradient(to right, rgba(255,255,255,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.22) 1px, transparent 1px)',
        backgroundSize: '56px 56px',
      }}
    />

    {/* Soft electric glow */}
    <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[780px] h-[360px] rounded-full bg-[#7FE3FF]/15 blur-3xl" />

    {/* Floating acid-lime bezier wireframe box (top-right desktop / subtle mobile) */}
    <svg
      viewBox="0 0 360 220"
      fill="none"
      aria-hidden="true"
      className="hidden md:block absolute top-24 right-8 lg:right-16 w-64 lg:w-80 opacity-80"
    >
      <rect
        x="18"
        y="24"
        width="310"
        height="156"
        rx="12"
        stroke="#BFFF0A"
        strokeWidth="2"
        strokeDasharray="7 6"
      />
      <rect x="12" y="18" width="12" height="12" fill="#BFFF0A" stroke="#17143A" strokeWidth="2" />
      <rect x="322" y="18" width="12" height="12" fill="#BFFF0A" stroke="#17143A" strokeWidth="2" />
      <rect x="12" y="174" width="12" height="12" fill="#BFFF0A" stroke="#17143A" strokeWidth="2" />
      <rect x="322" y="174" width="12" height="12" fill="#BFFF0A" stroke="#17143A" strokeWidth="2" />
      {/* Bezier curve inside */}
      <path d="M44 135 C110 35 230 165 300 62" stroke="#7FE3FF" strokeWidth="3" strokeLinecap="round" />
      <circle cx="44" cy="135" r="5" fill="#FF7BCA" stroke="#17143A" strokeWidth="2" />
      <circle cx="300" cy="62" r="5" fill="#FFD426" stroke="#17143A" strokeWidth="2" />
    </svg>

    {/* Left floating T-typography & swatch pill */}
    <div className="hidden lg:flex animate-varen-float absolute bottom-28 left-10 items-center gap-2 rounded-full border-2 border-[#17143A] bg-[#F4F2FF] px-3.5 py-2 shadow-[4px_4px_0px_#17143A]">
      <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[#17143A] text-xs font-black text-[#BFFF0A]">
        T
      </span>
      <span className="h-4 w-4 rounded-full border border-[#17143A] bg-[#BFFF0A]" />
      <span className="h-4 w-4 rounded-full border border-[#17143A] bg-[#FF5A3C]" />
      <span className="h-4 w-4 rounded-full border border-[#17143A] bg-[#FF7BCA]" />
      <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#17143A]">
        Style DNA
      </span>
    </div>
  </div>
);

/** Continuous marquee strip with burst separators */
export const VarenTickerBand: React.FC<{
  items: string[];
  variant?: 'lime' | 'periwinkle' | 'ink';
}> = ({ items, variant = 'lime' }) => {
  const styles =
    variant === 'lime'
      ? 'bg-[#BFFF0A] text-[#17143A] border-y-2 border-[#17143A]'
      : variant === 'periwinkle'
        ? 'bg-[#C9C4FF] text-[#17143A] border-y-2 border-[#17143A]'
        : 'bg-[#17143A] text-[#F4F2FF] border-y-2 border-[#17143A]';

  const burstColor = variant === 'ink' ? '#BFFF0A' : '#5546FF';
  const repeated = [...items, ...items, ...items, ...items];

  return (
    <div className={`w-full overflow-hidden py-3 ${styles}`}>
      <div className="animate-varen-marquee items-center gap-6">
        {repeated.map((label, idx) => (
          <div key={`${label}-${idx}`} className="flex shrink-0 items-center gap-6">
            <span className="font-varen-display text-lg sm:text-xl tracking-wide uppercase">
              {label}
            </span>
            <VarenBurstIcon className="w-4 h-4 sm:w-5 sm:h-5" color={burstColor} />
          </div>
        ))}
      </div>
    </div>
  );
};

interface VarenButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'lime' | 'dark' | 'pink' | 'white' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  showArrow?: boolean;
}

/** Pill CTA button with expanding arrow circle */
export const VarenButton: React.FC<VarenButtonProps> = ({
  variant = 'lime',
  size = 'md',
  showArrow = true,
  className = '',
  children,
  ...props
}) => {
  const variantClasses: Record<NonNullable<VarenButtonProps['variant']>, string> = {
    lime: 'bg-[#BFFF0A] text-[#17143A] border-2 border-[#17143A] hover:bg-[#d2ff4d] shadow-[4px_4px_0px_#17143A] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0px_#17143A]',
    dark: 'bg-[#17143A] text-[#FFFFFF] border-2 border-[#17143A] hover:bg-[#2a255c] shadow-[4px_4px_0px_#BFFF0A] active:translate-x-[2px] active:translate-y-[2px]',
    pink: 'bg-[#FF7BCA] text-[#17143A] border-2 border-[#17143A] hover:bg-[#ff94d6] shadow-[4px_4px_0px_#17143A] active:translate-x-[2px] active:translate-y-[2px]',
    white: 'bg-white text-[#17143A] border-2 border-[#17143A] hover:bg-[#F4F2FF] shadow-[4px_4px_0px_#17143A] active:translate-x-[2px] active:translate-y-[2px]',
    outline: 'bg-transparent text-white border-2 border-white/60 hover:bg-white/15',
  };

  const sizeClasses: Record<NonNullable<VarenButtonProps['size']>, string> = {
    sm: 'px-4 py-2 text-xs gap-2',
    md: 'px-5 py-2.5 text-sm gap-2.5',
    lg: 'px-6 py-3.5 text-sm sm:text-base gap-3',
  };

  const chipClasses =
    variant === 'dark'
      ? 'bg-[#BFFF0A] text-[#17143A]'
      : variant === 'outline'
        ? 'bg-white text-[#17143A]'
        : 'bg-[#17143A] text-white';

  return (
    <button
      {...props}
      className={`group inline-flex items-center justify-center rounded-full font-extrabold tracking-tight transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
    >
      <span>{children}</span>
      {showArrow && (
        <span
          className={`inline-flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-full transition-all duration-200 group-hover:w-9 ${chipClasses}`}
        >
          <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
        </span>
      )}
    </button>
  );
};

export const VarenWordmark: React.FC<{ onClick?: () => void; light?: boolean }> = ({
  onClick,
  light = true,
}) => (
  <button
    type="button"
    onClick={onClick}
    className="flex items-center gap-2.5 text-left group cursor-pointer focus:outline-none"
  >
    <div className="transition-transform duration-200 group-hover:scale-105 group-hover:-rotate-3 shrink-0">
      <ZingLogoMark size={38} />
    </div>
    <div className="leading-none">
      <span
        className={`font-varen-display text-xl sm:text-2xl tracking-wider block ${
          light ? 'text-white' : 'text-[#17143A]'
        }`}
      >
        ZING<span className="text-[#BFFF0A]">AI</span>
      </span>
      <span
        className={`text-[9px] font-bold uppercase tracking-[0.18em] block ${
          light ? 'text-white/75' : 'text-[#17143A]/70'
        }`}
      >
        AI Reels Studio
      </span>
    </div>
  </button>
);
