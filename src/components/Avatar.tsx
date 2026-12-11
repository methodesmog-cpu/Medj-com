import { useState } from 'react';
import { Users } from 'lucide-react';
import { sanitizePhotoUrl } from '../lib/validation';

interface AvatarProps {
  name: string;
  photoURL?: string;
  isGroup?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES = {
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Avatar({ name, photoURL, isGroup = false, size = 'md' }: AvatarProps) {
  const [imgError, setImgError] = useState(false);
  const sizeCls = SIZE_CLASSES[size];

  if (isGroup) {
    return (
      <div
        className={`${sizeCls} rounded-full bg-blue-600/10 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60 flex items-center justify-center shrink-0`}
        aria-hidden="true"
      >
        <Users className={size === 'sm' ? 'w-4 h-4' : 'w-5 h-5'} />
      </div>
    );
  }

  const safePhotoUrl = sanitizePhotoUrl(photoURL);

  if (safePhotoUrl && !imgError) {
    return (
      <img
        src={safePhotoUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${sizeCls} rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0 bg-slate-100 dark:bg-slate-800`}
      />
    );
  }

  return (
    <div
      className={`${sizeCls} rounded-full bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300/70 dark:border-slate-700 flex items-center justify-center font-display font-semibold shrink-0`}
      aria-label={name}
    >
      {getInitials(name)}
    </div>
  );
}
