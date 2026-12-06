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
    img: 'w-7 h-7 text-xs',
    badge: 'w-4 h-4 text-[9px] -bottom-1 -right-1',
    ring: 'border-2',
  },
  md: {
    container: 'w-12 h-12',
    img: 'w-10 h-10 text-sm',
    badge: 'w-5 h-5 text-[10px] -bottom-1 -right-1',
    ring: 'border-2',
  },
  lg: {
    container: 'w-16 h-16',
    img: 'w-13 h-13 text-base',
    badge: 'w-6 h-6 text-xs -bottom-1.5 -right-1.5',
    ring: 'border-[2.5px]',
  },
  xl: {
    container: 'w-24 h-24',
    img: 'w-20 h-20 text-xl',
    badge: 'w-7 h-7 text-xs -bottom-2 -right-2',
    ring: 'border-[3px]',
  },
  '2xl': {
    container: 'w-32 h-32',
    img: 'w-26 h-26 text-2xl',
    badge: 'w-8 h-8 text-sm -bottom-2 -right-2',
    ring: 'border-4',
  },
};

const FRAME_STYLES = {
  bronze: {
    border: 'border-amber-700/80 shadow-[0_0_12px_rgba(180,83,9,0.25)]',
    badgeBg: 'bg-gradient-to-br from-amber-700 to-amber-900 border-amber-600',
    ringColor: 'from-amber-600/40 via-amber-800/20 to-transparent',
  },
  silver: {
    border: 'border-slate-300 shadow-[0_0_14px_rgba(203,213,225,0.35)]',
    badgeBg: 'bg-gradient-to-br from-slate-300 to-slate-500 border-slate-200 text-zinc-950',
    ringColor: 'from-slate-200/50 via-slate-400/20 to-transparent',
  },
  gold: {
    border: 'border-yellow-400 shadow-[0_0_18px_rgba(250,204,21,0.45)]',
    badgeBg: 'bg-gradient-to-br from-amber-300 to-yellow-500 border-yellow-200 text-zinc-950',
    ringColor: 'from-yellow-400/60 via-amber-500/20 to-transparent',
  },
  emerald: {
    border: 'border-emerald-400 shadow-[0_0_20px_rgba(52,211,153,0.5)]',
    badgeBg: 'bg-gradient-to-br from-emerald-400 to-teal-600 border-emerald-300 text-zinc-950',
    ringColor: 'from-emerald-400/60 via-teal-500/20 to-transparent',
  },
  cosmic: {
    border: 'border-purple-400 shadow-[0_0_24px_rgba(192,132,252,0.6)] animate-pulse',
    badgeBg: 'bg-gradient-to-tr from-purple-500 via-pink-500 to-indigo-500 border-pink-300 text-white',
    ringColor: 'from-purple-500/60 via-pink-500/30 to-indigo-500/60',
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
    <div className={`relative inline-flex items-center justify-center shrink-0 ${sizeConfig.container} ${className}`}>
      {/* Outer ambient glow */}
      <div
        className={`absolute inset-0 rounded-full bg-gradient-to-br ${frameStyle.ringColor} blur-[2px]`}
      />

      {/* Main Avatar container with styled frame border */}
      <div
        className={`relative z-10 w-full h-full rounded-full flex items-center justify-center overflow-hidden bg-zinc-900 ${sizeConfig.ring} ${frameStyle.border}`}
      >
        {avatarUrl ? (
          <img
            src={avatarUrl}
            alt={displayName}
            className="w-full h-full object-cover"
            referrerPolicy="no-referrer"
            onError={(e) => {
              // Fallback to initials on image failure
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
          />
        ) : null}

        {/* Fallback initials if no image or error */}
        <div
          className={`w-full h-full rounded-full bg-gradient-to-br from-zinc-800 to-zinc-900 flex items-center justify-center font-bold text-zinc-200 select-none ${
            avatarUrl ? 'absolute inset-0 -z-10' : ''
          }`}
        >
          {initials}
        </div>
      </div>

      {/* Level Badge at corner */}
      {showBadge && level !== undefined && (
        <div
          className={`absolute z-20 rounded-full flex items-center justify-center font-black border font-mono shadow-md ${sizeConfig.badge} ${frameStyle.badgeBg}`}
          title={`Nível ${level}`}
        >
          {level}
        </div>
      )}
    </div>
  );
};
