interface EscoreLogoProps {
  compact?: boolean;
  tone?: 'auto' | 'light';
  className?: string;
}

export function EscoreLogo({ compact = false, tone = 'auto', className = '' }: EscoreLogoProps) {
  const isLightText = tone === 'light';
  return (
    <div className={`flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <svg
        width="34"
        height="34"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 drop-shadow-sm"
      >
        <rect
          width="36"
          height="36"
          rx="10"
          fill={isLightText ? '#0F1F3D' : '#0B1325'}
          stroke={isLightText ? 'rgba(34, 211, 238, 0.38)' : 'rgba(56, 189, 248, 0.22)'}
          strokeWidth="1"
        />
        {/* Open book spine and pages */}
        <path
          d="M8 25.5C11.2 24.3 14.8 24.3 18 26C21.2 24.3 24.8 24.3 28 25.5V15.5C24.8 14.3 21.2 14.3 18 16C14.8 14.3 11.2 14.3 8 15.5V25.5Z"
          stroke="#60A5FA"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <path d="M18 16V26" stroke="#38BDF8" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.85" />
        {/* Upward intelligent growth path */}
        <path
          d="M10.5 19.5L15 15L19 17.5L26 9.5"
          stroke="#22D3EE"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M22.2 9.5H26V13.3"
          stroke="#22D3EE"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {!compact && (
        <span
          className={`font-display text-[18px] font-bold tracking-[-0.025em] ${
            isLightText ? 'text-white' : 'text-slate-900 dark:text-slate-50'
          }`}
        >
          ESCORE
        </span>
      )}
    </div>
  );
}
