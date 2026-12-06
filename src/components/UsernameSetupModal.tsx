import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { AvatarWithFrame } from './AvatarWithFrame';
import { Sparkles, Shield, User, Lock, CheckCircle2, AlertCircle } from 'lucide-react';

const AVATAR_OPTIONS = [
  { id: 'chronos', label: 'Cronos', seed: 'chronos' },
  { id: 'valkyrie', label: 'Valkíria', seed: 'valkyrie' },
  { id: 'cyber', label: 'Ciborgue', seed: 'cyber' },
  { id: 'ninja', label: 'Sombra', seed: 'ninja' },
  { id: 'astral', label: 'Astral', seed: 'astral' },
  { id: 'titan', label: 'Titã', seed: 'titan' },
];

export const UsernameSetupModal: React.FC = () => {
  const { user, registerUsername } = useAuth();
  const [username, setUsername] = useState('');
  const [pin, setPin] = useState('');
  const [selectedAvatarSeed, setSelectedAvatarSeed] = useState(
    user?.photoURL ? 'google' : 'chronos'
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const previewAvatarUrl =
    selectedAvatarSeed === 'google' && user?.photoURL
      ? user.photoURL
      : `https://api.dicebear.com/7.x/bottts/svg?seed=${selectedAvatarSeed}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanUsername = username.trim().toLowerCase();
    if (cleanUsername.length < 3) {
      setErrorMessage('O nome de usuário deve ter pelo menos 3 caracteres.');
      return;
    }
    if (!/^[a-z0-9_]+$/.test(cleanUsername)) {
      setErrorMessage('Apenas letras minúsculas, números e sublinhados (_) são permitidos.');
      return;
    }

    setIsSubmitting(true);
    const result = await registerUsername(
      cleanUsername,
      pin.trim() || undefined,
      selectedAvatarSeed === 'google' ? undefined : selectedAvatarSeed
    );

    if (!result.success) {
      setErrorMessage(result.error || 'Erro ao registrar.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-lg bg-zinc-900 border border-zinc-800 rounded-3xl shadow-2xl p-6 sm:p-8 space-y-6 text-zinc-100">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" /> Boas-vindas ao TimeDuel
          </div>
          <h2 className="text-2xl font-black tracking-tight text-zinc-100">Configure seu Perfil</h2>
          <p className="text-xs sm:text-sm text-zinc-400">
            Defina sua identidade única para duelar nas salas multiplayer.
          </p>
        </div>

        {/* Live Preview Card */}
        <div className="flex items-center gap-4 p-4 rounded-2xl bg-zinc-950/60 border border-zinc-800/80">
          <AvatarWithFrame
            avatarUrl={previewAvatarUrl}
            displayName={username || user?.displayName || 'Duelista'}
            frame="bronze"
            level={1}
            size="lg"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-base text-zinc-100 truncate">
                {user?.displayName || 'Novo Duelista'}
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-semibold border border-amber-500/30 shrink-0">
                Novato
              </span>
            </div>
            <p className="text-xs font-mono text-emerald-400 truncate mt-0.5">
              @{username.toLowerCase() || 'seunome'}
            </p>
            <p className="text-[11px] text-zinc-500 mt-1">Nível 1 • Moldura Bronze Inicial • 0 pts</p>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Avatar Selector */}
          <div>
            <label className="block text-xs font-semibold text-zinc-300 uppercase tracking-wider mb-2">
              Escolha seu Avatar
            </label>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
              {user?.photoURL && (
                <button
                  type="button"
                  onClick={() => setSelectedAvatarSeed('google')}
                  className={`p-1.5 rounded-xl border flex flex-col items-center justify-center transition-all ${
                    selectedAvatarSeed === 'google'
                      ? 'border-emerald-400 bg-emerald-500/10 ring-2 ring-emerald-400/30'
                      : 'border-zinc-800 bg-zinc-800/40 hover:border-zinc-700'
                  }`}
                  title="Foto do Google"
                >
                  <img
                    src={user.photoURL}
                    alt="Google"
                    className="w-8 h-8 rounded-full object-cover"
                  />
                  <span className="text-[9px] text-zinc-400 mt-1">Google</span>
                </button>
              )}
              {AVATAR_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedAvatarSeed(opt.seed)}
                  className={`p-1.5 rounded-xl border flex flex-col items-center justify-center transition-all ${
                    selectedAvatarSeed === opt.seed
                      ? 'border-emerald-400 bg-emerald-500/10 ring-2 ring-emerald-400/30'
                      : 'border-zinc-800 bg-zinc-800/40 hover:border-zinc-700'
                  }`}
                >
                  <img
                    src={`https://api.dicebear.com/7.x/bottts/svg?seed=${opt.seed}`}
                    alt={opt.label}
                    className="w-8 h-8"
                  />
                  <span className="text-[9px] text-zinc-400 mt-1 truncate max-w-full">
                    {opt.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Username Input */}
          <div>
            <label
              htmlFor="username-input"
              className="block text-xs font-semibold text-zinc-300 uppercase tracking-wider mb-1.5"
            >
              Nome de Usuário Único <span className="text-emerald-400">*</span>
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-500">
                <span className="font-mono font-bold text-emerald-400">@</span>
              </div>
              <input
                id="username-input"
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                maxLength={20}
                placeholder="ex: cronos_master"
                className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-zinc-950/80 border border-zinc-700/80 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20 text-sm font-mono text-zinc-100 placeholder-zinc-500 transition-all outline-none"
              />
            </div>
            <p className="text-[11px] text-zinc-500 mt-1">
              3 a 20 caracteres alfanuméricos e sublinhado (_). Esse nome será seu identificador único.
            </p>
          </div>

          {/* Optional PIN / Password for profile */}
          <div>
            <label
              htmlFor="pin-input"
              className="block text-xs font-semibold text-zinc-300 uppercase tracking-wider mb-1.5"
            >
              Senha / PIN do Perfil <span className="text-zinc-500 font-normal lowercase">(opcional)</span>
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-zinc-500">
                <Lock className="w-4 h-4 text-zinc-400" />
              </div>
              <input
                id="pin-input"
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                maxLength={32}
                placeholder="Defina um PIN ou senha pessoal"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-zinc-950/80 border border-zinc-700/80 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20 text-sm text-zinc-100 placeholder-zinc-500 transition-all outline-none"
              />
            </div>
            <p className="text-[11px] text-zinc-500 mt-1">
              Camada extra para proteger edições de configurações e salas exclusivas.
            </p>
          </div>

          {/* Error Message */}
          {errorMessage && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs animate-in fade-in duration-200">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isSubmitting || username.trim().length < 3}
            className="w-full py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-50 disabled:cursor-not-allowed text-zinc-950 font-bold text-sm shadow-lg shadow-emerald-500/20 active:scale-98 transition-all flex items-center justify-center gap-2"
          >
            {isSubmitting ? (
              <span className="flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-zinc-950 border-t-transparent rounded-full animate-spin" />
                Validando nome e salvando...
              </span>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" /> Criar Perfil e Entrar no TimeDuel
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
