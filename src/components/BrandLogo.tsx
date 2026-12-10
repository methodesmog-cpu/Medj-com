import { useId } from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  iconOnly?: boolean;
  compactMobile?: boolean;
}

const ICON_SIZES = {
  sm: 'w-7 h-7 sm:w-8 sm:h-8',
  md: 'w-8 h-8 sm:w-9 sm:h-9',
  lg: 'w-10 h-10 sm:w-11 sm:h-11',
};

const TEXT_SIZES = {
  sm: 'text-sm sm:text-base',
  md: 'text-base sm:text-lg',
  lg: 'text-xl sm:text-2xl',
};

export function BrandLogo({
  size = 'md',
  iconOnly = false,
  compactMobile = false,
}: BrandLogoProps) {
  const gradId = useId();
  const accentId = useId();

  return (
    <div className="inline-flex items-center gap-2 sm:gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${ICON_SIZES[size]} shrink-0`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4F46E5" />
            <stop offset="100%" stopColor="#2563EB" />
          </linearGradient>
          <linearGradient id={accentId} x1="12" y1="12" x2="28" y2="28" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#E0E7FF" />
          </linearGradient>
        </defs>
        {/* Modern Rounded Chat-Shield Container */}
        <path
          d="M6 12C6 7.58172 9.58172 4 14 4H26C30.4183 4 34 7.58172 34 12V24C34 28.4183 30.4183 32 26 32H15.5L8.4 36.2C7.40219 36.7905 6.13556 36.0713 6.13556 34.9114V31.5C6.04618 30.8617 6 30.2099 6 29.55V12Z"
          fill={`url(#${gradId})`}
        />
        {/* Crisp Architectural "M" Monogram */}
        <path
          d="M12.5 24V13.5L20 20.5L27.5 13.5V24"
          stroke={`url(#${accentId})`}
          strokeWidth="2.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {!iconOnly && (
        <span
          className={`font-display ${TEXT_SIZES[size]} font-extrabold tracking-tight text-slate-900 dark:text-white ${
            compactMobile ? 'hidden min-[360px]:inline' : ''
          }`}
        >
          MEDJ<span className="text-indigo-600 dark:text-indigo-400">-COM</span>
        </span>
      )}
    </div>
  );
}
