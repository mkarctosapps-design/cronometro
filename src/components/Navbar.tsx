import React from 'react';
import { useAuth } from '../context/AuthContext';
import { AvatarWithFrame } from './AvatarWithFrame';
import { calculateLevel } from '../utils/levels';
import { 
  Zap, 
  Users, 
  Gamepad2, 
  User, 
  LogOut, 
  LogIn, 
  Sun, 
  Moon, 
  Flame,
  Shield,
  Menu,
  X
} from 'lucide-react';

interface NavbarProps {
  currentView: 'rooms' | 'catalog' | 'profile' | 'lobby';
  onNavigate: (view: 'rooms' | 'catalog' | 'profile') => void;
  isDarkMode: boolean;
  onToggleTheme: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  onNavigate,
  isDarkMode,
  onToggleTheme,
}) => {
  const { user, profile, logout, loginWithGoogle, loginAsGuest, isGuest } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  const levelInfo = profile ? calculateLevel(profile.points) : null;

  return (
    <header className="sticky top-0 z-40 w-full border-b border-zinc-800/80 bg-zinc-950/80 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Brand Logo */}
        <button
          onClick={() => onNavigate('rooms')}
          className="flex items-center gap-2.5 group cursor-pointer focus:outline-none"
        >
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 p-0.5 shadow-lg shadow-emerald-500/20 group-hover:scale-105 transition-transform">
            <div className="w-full h-full bg-zinc-950 rounded-[14px] flex items-center justify-center">
              <Zap className="w-5 h-5 text-emerald-400 group-hover:rotate-12 transition-transform" />
            </div>
          </div>
          <div className="text-left">
            <span className="text-lg font-black tracking-tight text-zinc-100 flex items-center gap-1">
              Time<span className="text-emerald-400">Duel</span>
            </span>
            <span className="text-[10px] text-zinc-400 tracking-wider uppercase font-semibold block -mt-1">
              Arena Multiplayer
            </span>
          </div>
        </button>

        {/* Desktop Nav Links */}
        <nav className="hidden md:flex items-center gap-1 bg-zinc-900/60 p-1 rounded-2xl border border-zinc-800/80">
          <button
            onClick={() => onNavigate('rooms')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
              currentView === 'rooms' || currentView === 'lobby'
                ? 'bg-zinc-800 text-emerald-400 shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Users className="w-3.5 h-3.5" /> Salas & Lobbies
          </button>

          <button
            onClick={() => onNavigate('catalog')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
              currentView === 'catalog'
                ? 'bg-zinc-800 text-emerald-400 shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5" /> Catálogo de Jogos
          </button>

          <button
            onClick={() => onNavigate('profile')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
              currentView === 'profile'
                ? 'bg-zinc-800 text-emerald-400 shadow-sm'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <User className="w-3.5 h-3.5" /> Meu Perfil
          </button>
        </nav>

        {/* Right Actions & User Profile */}
        <div className="flex items-center gap-3">
          {/* Theme Toggle */}
          <button
            onClick={onToggleTheme}
            aria-label="Alternar tema claro ou escuro"
            className="p-2 rounded-xl text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900 border border-zinc-800 transition-colors"
            title={isDarkMode ? 'Mudar para Tema Claro' : 'Mudar para Tema Escuro'}
          >
            {isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-400" />}
          </button>

          {profile ? (
            <div className="flex items-center gap-2.5">
              {/* Points Badge */}
              <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-mono font-bold text-amber-400">
                <Flame className="w-3.5 h-3.5 fill-amber-400" />
                <span>{profile.points} XP</span>
              </div>

              {/* Clickable Profile Avatar Button */}
              <button
                onClick={() => onNavigate('profile')}
                className="flex items-center gap-2 p-1 pl-1.5 pr-2 rounded-2xl bg-zinc-900/80 hover:bg-zinc-850 border border-zinc-800 hover:border-zinc-700 transition-all text-left"
              >
                <AvatarWithFrame
                  avatarUrl={profile.avatarUrl}
                  displayName={profile.displayName}
                  frame={profile.avatarFrame}
                  level={profile.level}
                  size="sm"
                  showBadge={true}
                />
                <div className="hidden lg:block text-left">
                  <span className="text-xs font-bold text-zinc-200 block truncate max-w-[100px]">
                    {profile.displayName}
                  </span>
                  <span className="text-[10px] font-mono text-emerald-400 block -mt-0.5">
                    Nível {profile.level}
                  </span>
                </div>
              </button>

              {/* Logout Button */}
              <button
                onClick={logout}
                aria-label="Sair da conta"
                className="p-2 rounded-xl text-zinc-400 hover:text-rose-400 hover:bg-rose-500/10 border border-zinc-800 transition-colors"
                title="Desconectar"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                onClick={loginAsGuest}
                className="hidden sm:inline-flex px-3 py-2 rounded-xl text-xs font-bold text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900 border border-zinc-800 transition-colors"
              >
                Visitante
              </button>

              <button
                onClick={loginWithGoogle}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-zinc-950 font-black text-xs shadow-lg shadow-emerald-500/20 active:scale-95 transition-all"
              >
                <LogIn className="w-3.5 h-3.5" /> Entrar com Google
              </button>
            </div>
          )}

          {/* Mobile Menu Toggle */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Abrir menu de navegação"
            className="md:hidden p-2 rounded-xl text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900 border border-zinc-800"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-zinc-800 bg-zinc-950 p-4 space-y-2 animate-in slide-in-from-top duration-200">
          <button
            onClick={() => {
              onNavigate('rooms');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-xs font-bold ${
              currentView === 'rooms'
                ? 'bg-zinc-800 text-emerald-400'
                : 'text-zinc-400 hover:bg-zinc-900'
            }`}
          >
            <Users className="w-4 h-4" /> Salas & Lobbies
          </button>

          <button
            onClick={() => {
              onNavigate('catalog');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-xs font-bold ${
              currentView === 'catalog'
                ? 'bg-zinc-800 text-emerald-400'
                : 'text-zinc-400 hover:bg-zinc-900'
            }`}
          >
            <Gamepad2 className="w-4 h-4" /> Catálogo de Jogos
          </button>

          <button
            onClick={() => {
              onNavigate('profile');
              setMobileMenuOpen(false);
            }}
            className={`w-full flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-xs font-bold ${
              currentView === 'profile'
                ? 'bg-zinc-800 text-emerald-400'
                : 'text-zinc-400 hover:bg-zinc-900'
            }`}
          >
            <User className="w-4 h-4" /> Meu Perfil
          </button>

          {!profile && (
            <button
              onClick={() => {
                loginAsGuest();
                setMobileMenuOpen(false);
              }}
              className="w-full py-2.5 rounded-xl border border-zinc-800 text-xs font-bold text-zinc-300 hover:bg-zinc-900 text-center"
            >
              Testar no Modo Visitante
            </button>
          )}
        </div>
      )}
    </header>
  );
};
