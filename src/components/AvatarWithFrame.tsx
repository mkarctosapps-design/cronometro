import React from 'react';

export interface AvatarWithFrameProps {
  avatarUrl?: string;
  displayName: string;
  frame?: 'bronze' | 'silver' | 'gold' | 'emerald' | 'cosmic';
  level?: number;
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  showBadge?: boolean;
  className?: string;
}

const SIZE_CONFIGS = {
  sm: {
    container: 'w-9 h-9',
    badge: 'w-4 h-4 text-[9px] -bottom-0.5 -right-0.5',
    ring: 'border-2',
  },
  md: {
    container: 'w-11 h-11',
    badge: 'w-5 h-5 text-[10px] -bottom-1 -right-1',
    ring: 'border-2',
  },
  lg: {
    container: 'w-16 h-16',
    badge: 'w-6 h-6 text-xs -bottom-1 -right-1',
    ring: 'border-2',
  },
  xl: {
    container: 'w-20 h-20',
    badge: 'w-6 h-6 text-xs -bottom-1 -right-1',
    ring: 'border-[3px]',
  },
  '2xl': {
    container: 'w-28 h-28',
    badge: 'w-7 h-7 text-xs -bottom-1 -right-1',
    ring: 'border-[3px]',
  },
};

const FRAME_STYLES = {
  bronze: {
    border: 'border-amber-600/80',
    badgeBg: 'bg-amber-700 border-amber-500 text-white',
  },
  silver: {
    border: 'border-slate-400',
    badgeBg: 'bg-slate-200 border-slate-400 text-zinc-900',
  },
  gold: {
    border: 'border-amber-400',
    badgeBg: 'bg-amber-400 border-amber-200 text-zinc-950',
  },
  emerald: {
    border: 'border-emerald-500',
    badgeBg: 'bg-emerald-500 border-emerald-300 text-zinc-950',
  },
  cosmic: {
    border: 'border-indigo-500',
    badgeBg: 'bg-indigo-600 border-indigo-400 text-white',
  },
};

export const AvatarWithFrame: React.FC<AvatarWithFrameProps> = ({
  avatarUrl,
  displayName,
  frame = 'bronze',
  level,
  size = 'md',
  showBadge = true,
  className = '',
}) => {
  const sizeConfig = SIZE_CONFIGS[size];
  const frameStyle = FRAME_STYLES[frame] || FRAME_STYLES.bronze;

  const initials = displayName
    ? displayName
        .split(' ')
        .map((n) => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : 'TD';

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 ${sizeConfig.container} ${className}`}
    >
      <div
        className={`relative z-10 w-full h-full rounded-full flex items-center justify-center overflow-hidden bg-zinc-100 dark:bg-zinc-900 ${sizeConfig.ring} ${frameStyle.border}`}
      >
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={displayName}
            className="w-full h-full object-cover"
            referrerPolicy="no-referrer"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
          />
        ) : null}

        <div
          className={`w-full h-full rounded-full bg-zinc-200 dark:bg-zinc-800 flex items-center justify-center font-semibold text-xs text-zinc-700 dark:text-zinc-200 select-none ${
            avatarUrl ? 'absolute inset-0 -z-10' : ''
          }`}
        >
          {initials}
        </div>
      </div>

      {showBadge && level !== undefined && (
        <div
          className={`absolute z-20 rounded-full flex items-center justify-center font-bold border font-mono ${sizeConfig.badge} ${frameStyle.badgeBg}`}
          title={`Nível ${level}`}
        >
          {level}
        </div>
      )}
    </div>
  );
};
