import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { isValidRoomCode } from '../utils/roomCode';
import { db } from '../firebase/config';
import { doc, getDoc, setDoc, updateDoc, increment } from 'firebase/firestore';
import { Room, RoomMember } from '../types';
import { LogIn, Lock, KeyRound, X, AlertCircle } from 'lucide-react';

interface JoinRoomModalProps {
  isOpen: boolean;
  prefilledCode?: string;
  onClose: () => void;
  onJoined: (roomId: string) => void;
}

export const JoinRoomModal: React.FC<JoinRoomModalProps> = ({
  isOpen,
  prefilledCode = '',
  onClose,
  onJoined,
}) => {
  const { profile, isGuest } = useAuth();
  const [code, setCode] = useState(prefilledCode);
  const [password, setPassword] = useState('');
  const [needsPassword, setNeedsPassword] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen || !profile) return null;

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanCode = code.trim().toUpperCase();
    if (!isValidRoomCode(cleanCode)) {
      setErrorMessage('O código da sala deve ter 6 caracteres alfanuméricos válidos.');
      return;
    }

    setIsChecking(true);

    try {
      if (isGuest) {
        // Fast-path for guest demo
        onJoined(cleanCode);
        onClose();
        return;
      }

      // Check Firestore room
      const roomRef = doc(db, 'rooms', cleanCode);
      const roomSnap = await getDoc(roomRef);

      if (!roomSnap.exists()) {
        setErrorMessage(`A sala com o código "${cleanCode}" não foi encontrada.`);
        setIsChecking(false);
        return;
      }

      const roomData = roomSnap.data() as Room;

      if (roomData.status === 'closed') {
        setErrorMessage('Esta sala foi encerrada pelo anfitrião.');
        setIsChecking(false);
        return;
      }

      // Check password if room is protected
      if (roomData.hasPassword && roomData.password) {
        if (!needsPassword && !password) {
          setNeedsPassword(true);
          setIsChecking(false);
          return;
        }

        if (password.trim() !== roomData.password) {
          setErrorMessage('Senha incorreta para esta sala protegida.');
          setIsChecking(false);
          return;
        }
      }

      // Check capacity
      if (roomData.playerCount >= roomData.maxPlayers) {
        // Check if user is already a member
        const memberRef = doc(db, 'rooms', cleanCode, 'members', profile.uid);
        const memberSnap = await getDoc(memberRef);
        if (!memberSnap.exists()) {
          setErrorMessage(`A sala já atingiu o limite máximo de ${roomData.maxPlayers} jogadores.`);
          setIsChecking(false);
          return;
        }
      }

      // Add user to room's members subcollection
      const newMember: RoomMember = {
        userId: profile.uid,
        username: profile.username,
        displayName: profile.displayName,
        avatarUrl: profile.avatarUrl,
        avatarFrame: profile.avatarFrame,
        level: profile.level,
        isHost: roomData.hostId === profile.uid,
        status: 'not_ready',
        joinedAt: new Date().toISOString(),
      };

      await setDoc(doc(db, 'rooms', cleanCode, 'members', profile.uid), newMember);

      // Increment playerCount if user is new to room
      try {
        await updateDoc(roomRef, {
          playerCount: increment(1),
          updatedAt: new Date().toISOString(),
        });
      } catch {
        // Soft fail if count update restricted
      }

      onJoined(cleanCode);
      onClose();
    } catch (err) {
      console.error('Error joining room:', err);
      setErrorMessage('Erro ao entrar na sala. Tente novamente.');
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-3xl shadow-2xl p-6 sm:p-7 space-y-5 text-zinc-100">
        <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <LogIn className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-zinc-100">Entrar em uma Sala</h3>
              <p className="text-xs text-zinc-400">Digite o código de 6 caracteres</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleJoin} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-zinc-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-zinc-400" /> Código da Sala (6 Dígitos)
            </label>
            <input
              type="text"
              required
              maxLength={6}
              placeholder="ex: X9K2L1"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              className="w-full px-4 py-3 rounded-xl bg-zinc-950 border border-zinc-700/80 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400/20 text-center font-mono text-xl font-bold tracking-widest text-emerald-400 placeholder-zinc-600 outline-none uppercase transition-all"
            />
          </div>

          {needsPassword && (
            <div className="animate-in fade-in slide-in-from-top-2 duration-200">
              <label className="block text-xs font-semibold text-zinc-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-amber-400" /> Sala Protegida por Senha
              </label>
              <input
                type="password"
                required
                maxLength={30}
                placeholder="Digite a senha da sala"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-700/80 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-400/20 text-sm text-zinc-100 placeholder-zinc-500 outline-none transition-all"
              />
            </div>
          )}

          {errorMessage && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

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
              disabled={isChecking || code.trim().length !== 6}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-50 text-zinc-950 font-bold text-xs shadow-lg shadow-emerald-500/20 transition-all flex items-center gap-1.5"
            >
              {isChecking ? 'Verificando...' : needsPassword ? 'Confirmar e Entrar' : 'Entrar no Lobby'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
