import React from 'react';
import { useAuth } from '../context/AuthContext';
import { AvatarWithFrame } from './AvatarWithFrame';
import { LogOut, Sun, Moon, Menu, X } from 'lucide-react';

interface NavbarProps {
  currentView: 'rooms' | 'catalog' | 'profile' | 'lobby';
  onNavigate: (view: 'rooms' | 'catalog' | 'profile') => void;
  isDarkMode: boolean;
  onToggleTheme: () => void;
}

export const GoogleLogo: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
    />
  </svg>
);

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  onNavigate,
  isDarkMode,
  onToggleTheme,
}) => {
  const { profile, logout, loginWithGoogle, isSigningIn } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white/85 dark:bg-[#09090B]/85 backdrop-blur-md">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          onClick={() => onNavigate('rooms')}
          className="text-lg font-bold tracking-tight text-zinc-900 dark:text-zinc-100 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-md"
        >
          Time<span className="text-indigo-600 dark:text-indigo-400">Duel</span>
        </button>

        {/* Zone 2: Clean typographic navigation links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
          <button
            onClick={() => onNavigate('rooms')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              currentView === 'rooms' || currentView === 'lobby'
                ? 'border-indigo-600 dark:border-indigo-400 text-zinc-900 dark:text-zinc-100 font-semibold'
                : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            Salas
          </button>

          <button
            onClick={() => onNavigate('catalog')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              currentView === 'catalog'
                ? 'border-indigo-600 dark:border-indigo-400 text-zinc-900 dark:text-zinc-100 font-semibold'
                : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            Catálogo
          </button>

          <button
            onClick={() => onNavigate('profile')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              currentView === 'profile'
                ? 'border-indigo-600 dark:border-indigo-400 text-zinc-900 dark:text-zinc-100 font-semibold'
                : 'border-transparent text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            Perfil
          </button>
        </nav>

        {/* Zone 3: Primary Action & Theme Switch */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={onToggleTheme}
            aria-label="Alternar tema claro ou escuro"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition-colors cursor-pointer"
            title={isDarkMode ? 'Mudar para Tema Claro' : 'Mudar para Tema Escuro'}
          >
            {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {profile ? (
            <div className="flex items-center gap-2">
              <button
                onClick={() => onNavigate('profile')}
                className="flex items-center gap-2.5 pl-1 pr-2.5 py-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition-colors text-left cursor-pointer"
              >
                <AvatarWithFrame
                  avatarUrl={profile.avatarUrl}
                  displayName={profile.displayName}
                  frame={profile.avatarFrame}
                  level={profile.level}
                  size="sm"
                  showBadge={true}
                />
                <div className="hidden lg:block">
                  <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 block truncate max-w-[110px]">
                    {profile.displayName}
                  </span>
                  <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 block -mt-0.5 tabular-nums">
                    Nível {profile.level} · {profile.points} XP
                  </span>
                </div>
              </button>

              <button
                onClick={logout}
                aria-label="Sair da conta"
                className="w-9 h-9 rounded-lg flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                title="Sair"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={loginWithGoogle}
              disabled={isSigningIn}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-200 text-white dark:text-zinc-950 font-semibold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <GoogleLogo className="w-3.5 h-3.5" />
              {isSigningIn ? 'Conectando...' : 'Entrar com Google'}
            </button>
          )}

          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Abrir menu de navegação"
            className="md:hidden w-9 h-9 rounded-lg flex items-center justify-center text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#09090B] px-4 py-3 flex items-center justify-around text-sm font-medium">
          <button
            onClick={() => {
              onNavigate('rooms');
              setMobileMenuOpen(false);
            }}
            className={`px-3 py-2 rounded-lg ${
              currentView === 'rooms' || currentView === 'lobby'
                ? 'text-indigo-600 dark:text-indigo-400 font-semibold'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            Salas
          </button>
          <button
            onClick={() => {
              onNavigate('catalog');
              setMobileMenuOpen(false);
            }}
            className={`px-3 py-2 rounded-lg ${
              currentView === 'catalog'
                ? 'text-indigo-600 dark:text-indigo-400 font-semibold'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            Catálogo
          </button>
          <button
            onClick={() => {
              onNavigate('profile');
              setMobileMenuOpen(false);
            }}
            className={`px-3 py-2 rounded-lg ${
              currentView === 'profile'
                ? 'text-indigo-600 dark:text-indigo-400 font-semibold'
                : 'text-zinc-600 dark:text-zinc-400'
            }`}
          >
            Perfil
          </button>
        </div>
      )}
    </header>
  );
};
