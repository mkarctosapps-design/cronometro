import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { AvatarWithFrame } from './AvatarWithFrame';
import { AlertCircle, CheckCircle2 } from 'lucide-react';

const AVATAR_OPTIONS = [
  { id: 'chronos', label: 'Cronos', seed: 'chronos' },
  { id: 'valkyrie', label: 'Valkíria', seed: 'valkyrie' },
  { id: 'cyber', label: 'Ciborgue', seed: 'cyber' },
  { id: 'ninja', label: 'Sombra', seed: 'ninja' },
  { id: 'astral', label: 'Astral', seed: 'astral' },
  { id: 'titan', label: 'Titã', seed: 'titan' },
];

export const UsernameSetupModal: React.FC = () => {
  const { user, registerUsername, logout } = useAuth();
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="w-full max-w-lg bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl p-6 sm:p-8 space-y-6 text-zinc-900 dark:text-zinc-100">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-xl font-bold tracking-tight">Configure seu perfil</h2>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Escolha um nome de usuário único para entrar nas salas.
            </p>
          </div>
          <button
            type="button"
            onClick={logout}
            className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 cursor-pointer"
          >
            Trocar conta
          </button>
        </div>

        <div className="flex items-center gap-4 p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
          <AvatarWithFrame
            avatarUrl={previewAvatarUrl}
            displayName={username || user?.displayName || 'Duelista'}
            frame="bronze"
            level={1}
            size="lg"
          />
          <div className="min-w-0 flex-1">
            <span className="font-semibold text-base block truncate">
              {user?.displayName || 'Novo Duelista'}
            </span>
            <p className="text-xs font-mono text-indigo-600 dark:text-indigo-400 truncate mt-0.5">
              @{username.toLowerCase() || 'seunome'}
            </p>
            <p className="text-xs text-zinc-500 mt-1">Nível 1 · Moldura Bronze</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-2">
              Avatar
            </label>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
              {user?.photoURL && (
                <button
                  type="button"
                  onClick={() => setSelectedAvatarSeed('google')}
                  className={`p-1.5 rounded-xl border flex flex-col items-center justify-center transition-colors cursor-pointer ${
                    selectedAvatarSeed === 'google'
                      ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-500/10'
                      : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <img
                    src={user.photoURL}
                    alt="Google"
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-full object-cover"
                  />
                  <span className="text-[10px] text-zinc-500 mt-1">Google</span>
                </button>
              )}
              {AVATAR_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedAvatarSeed(opt.seed)}
                  className={`p-1.5 rounded-xl border flex flex-col items-center justify-center transition-colors cursor-pointer ${
                    selectedAvatarSeed === opt.seed
                      ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-500/10'
                      : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <img
                    src={`https://api.dicebear.com/7.x/bottts/svg?seed=${opt.seed}`}
                    alt={opt.label}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8"
                  />
                  <span className="text-[10px] text-zinc-500 mt-1 truncate max-w-full">
                    {opt.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="username-input"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              Nome de usuário único
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-3.5 flex items-center font-mono text-sm text-zinc-400">
                @
              </span>
              <input
                id="username-input"
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                maxLength={20}
                placeholder="cronos_master"
                className="w-full pl-8 pr-4 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 focus:border-indigo-500 text-sm font-mono outline-none"
              />
            </div>
            <p className="text-xs text-zinc-500 mt-1">
              3 a 20 caracteres (letras minúsculas, números e _).
            </p>
          </div>

          <div>
            <label
              htmlFor="pin-input"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              Senha / PIN do perfil <span className="text-zinc-400 font-normal">(opcional)</span>
            </label>
            <input
              id="pin-input"
              type="password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              maxLength={32}
              placeholder="Defina uma senha pessoal opcional"
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 focus:border-indigo-500 text-sm outline-none"
            />
          </div>

          {errorMessage && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting || username.trim().length < 3}
            className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold text-sm shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            {isSubmitting ? (
              'Validando e salvando...'
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" /> Criar perfil e entrar
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};
