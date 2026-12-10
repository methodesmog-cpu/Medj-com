import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { LANGUAGE_OPTIONS, type LanguageCode } from '../lib/i18n';

export function FlagIcon({ code, className = 'w-5 h-3.5' }: { code: LanguageCode; className?: string }) {
  const maskId = useId();

  if (code === 'ar') {
    // Drapeau de l'Algérie
    return (
      <svg
        viewBox="0 0 30 20"
        className={`${className} rounded-[2px] border border-black/10 dark:border-white/15 shrink-0`}
        aria-hidden="true"
      >
        <defs>
          <mask id={maskId}>
            <rect width="30" height="20" fill="#FFFFFF" />
            <circle cx="16.4" cy="10" r="4" fill="#000000" />
          </mask>
        </defs>
        <rect x="0" y="0" width="15" height="20" fill="#006233" />
        <rect x="15" y="0" width="15" height="20" fill="#FFFFFF" />
        <circle cx="15" cy="10" r="5" fill="#D21034" mask={`url(#${maskId})`} />
        <polygon
          points="17.2,7.8 17.7,9.3 19.3,9.3 18,10.2 18.5,11.7 17.2,10.8 15.9,11.7 16.4,10.2 15.1,9.3 16.7,9.3"
          fill="#D21034"
        />
      </svg>
    );
  }

  if (code === 'fr') {
    // Drapeau de la France
    return (
      <svg
        viewBox="0 0 30 20"
        className={`${className} rounded-[2px] border border-black/10 dark:border-white/15 shrink-0`}
        aria-hidden="true"
      >
        <rect x="0" y="0" width="10" height="20" fill="#0055A4" />
        <rect x="10" y="0" width="10" height="20" fill="#FFFFFF" />
        <rect x="20" y="0" width="10" height="20" fill="#EF4135" />
      </svg>
    );
  }

  // Drapeau des États-Unis (USA)
  return (
    <svg
      viewBox="0 0 30 20"
      className={`${className} rounded-[2px] border border-black/10 dark:border-white/15 shrink-0`}
      aria-hidden="true"
    >
      <rect width="30" height="20" fill="#FFFFFF" />
      <rect y="0" width="30" height="1.54" fill="#B22234" />
      <rect y="3.08" width="30" height="1.54" fill="#B22234" />
      <rect y="6.15" width="30" height="1.54" fill="#B22234" />
      <rect y="9.23" width="30" height="1.54" fill="#B22234" />
      <rect y="12.31" width="30" height="1.54" fill="#B22234" />
      <rect y="15.38" width="30" height="1.54" fill="#B22234" />
      <rect y="18.46" width="30" height="1.54" fill="#B22234" />
      <rect x="0" y="0" width="12.5" height="10.77" fill="#3C3B6E" />
      <g fill="#FFFFFF">
        <circle cx="2.2" cy="2" r="0.6" />
        <circle cx="5.2" cy="2" r="0.6" />
        <circle cx="8.2" cy="2" r="0.6" />
        <circle cx="10.8" cy="2" r="0.6" />
        <circle cx="3.7" cy="4" r="0.6" />
        <circle cx="6.7" cy="4" r="0.6" />
        <circle cx="9.5" cy="4" r="0.6" />
        <circle cx="2.2" cy="6" r="0.6" />
        <circle cx="5.2" cy="6" r="0.6" />
        <circle cx="8.2" cy="6" r="0.6" />
        <circle cx="10.8" cy="6" r="0.6" />
        <circle cx="3.7" cy="8.2" r="0.6" />
        <circle cx="6.7" cy="8.2" r="0.6" />
        <circle cx="9.5" cy="8.2" r="0.6" />
      </g>
    </svg>
  );
}

interface LanguageSelectorProps {
  variant?: 'inline' | 'dropdown';
  showFullNames?: boolean;
}

export function LanguageSelector({
  variant = 'inline',
  showFullNames = false,
}: LanguageSelectorProps) {
  const { lang, setLang, option } = useLanguage();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  if (variant === 'dropdown') {
    return (
      <div ref={containerRef} className="relative">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-label={option.label}
          title={option.label}
          className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FlagIcon code={option.code} className="w-4 h-3" />
          <span>{option.shortLabel}</span>
          <ChevronDown className="w-3 h-3 text-slate-400" />
        </button>

        {open && (
          <div className="absolute end-0 mt-1.5 w-40 max-w-[calc(100vw-1.5rem)] bg-white dark:bg-[#0F1623] border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg py-1 z-50">
            {LANGUAGE_OPTIONS.map((item) => {
              const active = item.code === lang;
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => {
                    setLang(item.code);
                    setOpen(false);
                  }}
                  className={`w-full min-h-[40px] px-3 py-2 flex items-center gap-2.5 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <FlagIcon code={item.code} className="w-5 h-3.5" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label="Language"
      className="inline-flex items-center gap-0.5 sm:gap-1 p-0.5 sm:p-1 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-100/80 dark:bg-[#0B101B]"
    >
      {LANGUAGE_OPTIONS.map((item) => {
        const active = item.code === lang;
        return (
          <button
            key={item.code}
            type="button"
            onClick={() => setLang(item.code)}
            title={`${item.label} (${item.countryName})`}
            aria-label={item.label}
            className={`inline-flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              active
                ? 'bg-white dark:bg-[#162033] text-slate-900 dark:text-white shadow-2xs border border-slate-200/70 dark:border-slate-700'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <FlagIcon code={item.code} className="w-3.5 h-2.5 sm:w-4 sm:h-3" />
            <span className={showFullNames ? 'inline' : 'hidden sm:inline'}>{item.label}</span>
            {!showFullNames && <span className="sm:hidden">{item.shortLabel}</span>}
          </button>
        );
      })}
    </div>
  );
}
