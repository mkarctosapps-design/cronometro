import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { generateRoomCode } from '../utils/roomCode';
import { GAME_CATALOG } from '../games/registry';
import { TIMER_MODE_CONFIG, TOLERANCE_OPTIONS } from '../games/stopInTimeLogic';
import { db } from '../firebase/config';
import { doc, setDoc } from 'firebase/firestore';
import { Room, RoomMember, TimerMode } from '../types';
import { X, Check } from 'lucide-react';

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
    const cleanPassword = password.trim();
    const hasPassword = Boolean(cleanPassword);

    const newRoom: Room = {
      id: roomCode,
      code: roomCode,
      name,
      ...(hasPassword ? { password: cleanPassword } : {}),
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl p-6 space-y-5 text-zinc-900 dark:text-zinc-100">
        <div className="flex items-center justify-between pb-3 border-b border-zinc-100 dark:border-zinc-800">
          <div>
            <h3 className="text-lg font-semibold">Criar nova sala</h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Configure código, senha e regras do cronômetro
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de criar sala"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="create-room-name"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              Nome da sala
            </label>
            <input
              id="create-room-name"
              type="text"
              required
              maxLength={40}
              placeholder="ex: Arena dos Mestres"
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 focus:border-indigo-500 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="create-room-password"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5"
            >
              Senha da sala <span className="text-zinc-400 font-normal">(opcional)</span>
            </label>
            <input
              id="create-room-password"
              type="password"
              maxLength={30}
              placeholder="Deixe vazio para sala aberta"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 focus:border-indigo-500 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Limite de jogadores
            </label>
            <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900">
              {[2, 3, 4, 5].map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => setMaxPlayers(count)}
                  className={`py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    maxPlayers === count
                      ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  {count} jogadores
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Modo do cronômetro
            </label>
            <div className="space-y-1.5">
              {(['hidden', 'hide_after_05s', 'visible'] as TimerMode[]).map((mode) => {
                const info = TIMER_MODE_CONFIG[mode];
                const isSelected = timerMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setTimerMode(mode)}
                    className={`w-full p-3 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-500/10'
                        : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/50 hover:border-zinc-300 dark:hover:border-zinc-700'
                    }`}
                  >
                    <div>
                      <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {info.label}
                      </span>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {info.shortDesc}
                      </p>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Margem de acerto
            </label>
            <div className="grid grid-cols-5 gap-1.5 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900">
              {TOLERANCE_OPTIONS.map((tol) => (
                <button
                  key={tol}
                  type="button"
                  onClick={() => setToleranceSeconds(tol)}
                  className={`py-2 rounded-lg text-xs font-mono font-medium transition-colors cursor-pointer ${
                    toleranceSeconds === tol
                      ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  ±{tol.toFixed(2).replace('.', ',')}s
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Minijogo inicial
            </label>
            <div className="space-y-1.5">
              {GAME_CATALOG.slice(0, 3).map((game) => (
                <button
                  key={game.id}
                  type="button"
                  onClick={() => setSelectedGameId(game.id)}
                  className={`w-full p-3 rounded-xl border flex items-center justify-between text-left transition-colors cursor-pointer ${
                    selectedGameId === game.id
                      ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-500/10'
                      : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/50 hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {game.title}
                      </span>
                      <span className="text-[11px] text-zinc-500">
                        {game.available ? '· Disponível' : '· Em breve'}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate max-w-xs">
                      {game.tagline}
                    </p>
                  </div>
                  {selectedGameId === game.id && (
                    <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  )}
                </button>
              ))}
            </div>
          </div>

          {errorMessage && (
            <p className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 p-3 rounded-xl border border-rose-200 dark:border-rose-500/30">
              {errorMessage}
            </p>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting || roomName.trim().length < 2}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold text-xs shadow-sm transition-colors cursor-pointer"
            >
              {isSubmitting ? 'Criando sala...' : 'Criar sala'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
