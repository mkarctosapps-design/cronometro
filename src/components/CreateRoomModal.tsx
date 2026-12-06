import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { generateRoomCode } from '../utils/roomCode';
import { GAME_CATALOG } from '../games/registry';
import { TIMER_MODE_CONFIG, TOLERANCE_OPTIONS } from '../games/stopInTimeLogic';
import { db } from '../firebase/config';
import { doc, setDoc } from 'firebase/firestore';
import { Room, RoomMember, TimerMode } from '../types';
import { PlusCircle, Lock, Users, X, Check, Timer, Crosshair } from 'lucide-react';

interface CreateRoomModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRoomCreated: (roomId: string) => void;
  initialGameId?: string;
}

export const CreateRoomModal: React.FC<CreateRoomModalProps> = ({
  isOpen,
  onClose,
  onRoomCreated,
  initialGameId,
}) => {
  const { profile, isGuest } = useAuth();
  const [roomName, setRoomName] = useState('');
  const [password, setPassword] = useState('');
  const [maxPlayers, setMaxPlayers] = useState<number>(4);
  const [selectedGameId, setSelectedGameId] = useState<string>(initialGameId || 'stop-in-time');
  const [timerMode, setTimerMode] = useState<TimerMode>('hidden');
  const [toleranceSeconds, setToleranceSeconds] = useState<number>(0.05);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && initialGameId) {
      setSelectedGameId(initialGameId);
    }
  }, [isOpen, initialGameId]);

  if (!isOpen || !profile) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const name = roomName.trim();
    if (name.length < 2) {
      setErrorMessage('O nome da sala deve ter pelo menos 2 caracteres.');
      return;
    }

    setIsSubmitting(true);
    const roomCode = generateRoomCode();
    const hasPassword = Boolean(password.trim());

    const newRoom: Room = {
      id: roomCode,
      code: roomCode,
      name,
      password: hasPassword ? password.trim() : undefined,
      hasPassword,
      hostId: profile.uid,
      hostName: profile.displayName,
      maxPlayers,
      playerCount: 1,
      status: 'waiting',
      selectedGameId,
      timerMode,
      toleranceSeconds,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const hostMember: RoomMember = {
      userId: profile.uid,
      username: profile.username,
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
      avatarFrame: profile.avatarFrame,
      level: profile.level,
      isHost: true,
      status: 'ready',
      lastSeenAt: new Date().toISOString(),
      joinedAt: new Date().toISOString(),
    };

    try {
      if (!isGuest) {
        await setDoc(doc(db, 'rooms', roomCode), newRoom);
        await setDoc(doc(db, 'rooms', roomCode, 'members', profile.uid), hostMember);
      }
      onRoomCreated(roomCode);
      onClose();
    } catch (err) {
      console.error('Failed to create room:', err);
      setErrorMessage('Erro ao criar sala. Verifique a conexão.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-zinc-900 border border-zinc-800 rounded-3xl shadow-2xl p-6 sm:p-7 space-y-5 text-zinc-100">
        <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <PlusCircle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-zinc-100">Criar Nova Sala</h3>
              <p className="text-xs text-zinc-400">Configure seu lobby de duelo multiplayer</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de criar sala"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Room Name */}
          <div>
            <label
              htmlFor="create-room-name"
              className="block text-xs font-semibold text-zinc-300 uppercase tracking-wider mb-1.5"
            >
              Nome da Sala <span className="text-emerald-400">*</span>
            </label>
            <input
              id="create-room-name"
              type="text"
              required
              maxLength={40}
              placeholder="ex: Duelo dos Mestres, Arena do Tempo"
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-700/80 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20 text-sm text-zinc-100 placeholder-zinc-500 outline-none transition-all"
            />
          </div>

          {/* Password (Optional) */}
          <div>
            <label
              htmlFor="create-room-password"
              className="block text-xs font-semibold text-zinc-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5 text-zinc-400" /> Senha da Sala{' '}
              <span className="text-zinc-500 font-normal lowercase">(opcional)</span>
            </label>
            <input
              id="create-room-password"
              type="password"
              maxLength={30}
              placeholder="Deixe em branco para sala pública"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-700/80 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-400/20 text-sm text-zinc-100 placeholder-zinc-500 outline-none transition-all"
            />
          </div>

          {/* Max Players Selector (2 to 5) */}
          <div>
            <label className="block text-xs font-semibold text-zinc-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-zinc-400" /> Limite de Jogadores
            </label>
            <div className="grid grid-cols-4 gap-2">
              {[2, 3, 4, 5].map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => setMaxPlayers(count)}
                  className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                    maxPlayers === count
                      ? 'bg-emerald-500/15 border-emerald-400 text-emerald-300 shadow-sm'
                      : 'bg-zinc-950/60 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  {count} Jog.
                </button>
              ))}
            </div>
          </div>

          {/* Timer Mode Selection */}
          <div>
            <label className="block text-xs font-semibold text-zinc-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <Timer className="w-3.5 h-3.5 text-emerald-400" /> Modo do Cronômetro
            </label>
            <div className="space-y-2">
              {(['hidden', 'hide_after_05s', 'visible'] as TimerMode[]).map((mode) => {
                const info = TIMER_MODE_CONFIG[mode];
                const isSelected = timerMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setTimerMode(mode)}
                    className={`w-full p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'bg-emerald-500/10 border-emerald-400'
                        : 'bg-zinc-950/60 border-zinc-800 hover:border-zinc-700'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-zinc-100">{info.label}</span>
                        {mode === 'hidden' && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-semibold">
                            Padrão
                          </span>
                        )}
                        {mode === 'visible' && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold">
                            Sem pontos extras
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-0.5">{info.shortDesc}</p>
                    </div>
                    {isSelected && (
                      <div className="w-5 h-5 rounded-full bg-emerald-400 flex items-center justify-center text-zinc-950 shrink-0">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tolerance Configuration */}
          <div>
            <label className="block text-xs font-semibold text-zinc-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <Crosshair className="w-3.5 h-3.5 text-emerald-400" /> Margem de Acerto
            </label>
            <div className="grid grid-cols-5 gap-1.5">
              {TOLERANCE_OPTIONS.map((tol) => (
                <button
                  key={tol}
                  type="button"
                  onClick={() => setToleranceSeconds(tol)}
                  className={`py-2 rounded-xl text-[11px] font-mono font-bold border transition-all ${
                    toleranceSeconds === tol
                      ? 'bg-emerald-500/15 border-emerald-400 text-emerald-300'
                      : 'bg-zinc-950/60 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                  }`}
                >
                  ±{tol.toFixed(2).replace('.', ',')}s
                </button>
              ))}
            </div>
          </div>

          {/* Game Selection */}
          <div>
            <label className="block text-xs font-semibold text-zinc-300 uppercase tracking-wider mb-1.5">
              Minijogo Inicial
            </label>
            <div className="space-y-2">
              {GAME_CATALOG.slice(0, 3).map((game) => (
                <button
                  key={game.id}
                  type="button"
                  onClick={() => setSelectedGameId(game.id)}
                  className={`w-full p-2.5 rounded-xl border flex items-center justify-between text-left transition-all ${
                    selectedGameId === game.id
                      ? 'bg-emerald-500/10 border-emerald-400'
                      : 'bg-zinc-950/60 border-zinc-800 hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-xl">{game.icon}</span>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-zinc-200">{game.title}</span>
                        {game.available ? (
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 font-semibold">
                            Disponível
                          </span>
                        ) : (
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-zinc-800 text-zinc-500 font-semibold">
                            Em Breve
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-400 truncate max-w-xs">{game.tagline}</p>
                    </div>
                  </div>
                  {selectedGameId === game.id && (
                    <div className="w-5 h-5 rounded-full bg-emerald-400 flex items-center justify-center text-zinc-950 shrink-0">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </div>
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Error Message */}
          {errorMessage && (
            <p className="text-xs text-rose-400 bg-rose-500/10 p-2.5 rounded-xl border border-rose-500/30">
              {errorMessage}
            </p>
          )}

          {/* Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-zinc-700 bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-300 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting || roomName.trim().length < 2}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-50 text-zinc-950 font-bold text-xs shadow-lg shadow-emerald-500/20 transition-all flex items-center gap-1.5"
            >
              {isSubmitting ? 'Gerando Código...' : 'Criar Sala e Ir ao Lobby'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
