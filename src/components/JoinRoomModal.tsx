import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { isValidRoomCode } from '../utils/roomCode';
import { db } from '../firebase/config';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  increment,
  where,
} from 'firebase/firestore';
import { Room } from '../types';
import { buildRoomMemberPayload } from '../utils/roomHelpers';
import { X, AlertCircle } from 'lucide-react';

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

  useEffect(() => {
    if (isOpen) {
      setCode(prefilledCode);
      setPassword('');
      setNeedsPassword(false);
      setErrorMessage(null);
    }
  }, [isOpen, prefilledCode]);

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
        onJoined(cleanCode);
        onClose();
        return;
      }

      let targetRoomId = cleanCode;
      let roomRef = doc(db, 'rooms', cleanCode);
      let roomSnap = await getDoc(roomRef);

      if (!roomSnap.exists()) {
        const byCodeQuery = query(
          collection(db, 'rooms'),
          where('code', '==', cleanCode),
          where('status', 'in', ['waiting', 'in_game']),
          limit(1)
        );
        const byCodeSnap = await getDocs(byCodeQuery);
        if (!byCodeSnap.empty) {
          const matchedDoc = byCodeSnap.docs[0];
          targetRoomId = matchedDoc.id;
          roomRef = doc(db, 'rooms', targetRoomId);
          roomSnap = matchedDoc;
        }
      }

      if (!roomSnap.exists()) {
        setErrorMessage(`A sala com código "${cleanCode}" não foi encontrada.`);
        setIsChecking(false);
        return;
      }

      const roomData = { ...(roomSnap.data() as Room), id: targetRoomId };

      if (roomData.status === 'closed') {
        setErrorMessage('Esta sala foi encerrada pelo anfitrião.');
        setIsChecking(false);
        return;
      }

      if (roomData.hasPassword && roomData.password) {
        if (!needsPassword && !password) {
          setNeedsPassword(true);
          setIsChecking(false);
          return;
        }

        if (password.trim() !== roomData.password) {
          setErrorMessage('Senha incorreta para esta sala.');
          setIsChecking(false);
          return;
        }
      }

      const memberRef = doc(db, 'rooms', targetRoomId, 'members', profile.uid);
      const memberSnap = await getDoc(memberRef);

      if (!memberSnap.exists() && roomData.playerCount >= roomData.maxPlayers) {
        setErrorMessage(`A sala atingiu o limite máximo de ${roomData.maxPlayers} jogadores.`);
        setIsChecking(false);
        return;
      }

      const newMember = buildRoomMemberPayload(
        profile,
        roomData.hostId,
        memberSnap.exists() ? memberSnap.data() : null
      );

      await setDoc(memberRef, newMember);

      if (!memberSnap.exists()) {
        try {
          await updateDoc(roomRef, {
            playerCount: increment(1),
            updatedAt: new Date().toISOString(),
          });
        } catch {
          // Soft fail if count update restricted
        }
      }

      onJoined(targetRoomId);
      onClose();
    } catch (err) {
      console.error('Error joining room:', err);
      setErrorMessage('Erro ao entrar na sala. Tente novamente.');
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl p-6 space-y-5 text-zinc-900 dark:text-zinc-100">
        <div className="flex items-center justify-between pb-3 border-b border-zinc-100 dark:border-zinc-800">
          <div>
            <h3 className="text-lg font-semibold">Entrar em uma sala</h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Informe o código de 6 dígitos compartilhado
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleJoin} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Código da sala
            </label>
            <input
              type="text"
              required
              maxLength={6}
              placeholder="X9K2L1"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              className="w-full px-4 py-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 focus:border-indigo-500 text-center font-mono text-xl font-bold tracking-widest text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 outline-none uppercase"
            />
          </div>

          {needsPassword && (
            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Senha da sala
              </label>
              <input
                type="password"
                required
                maxLength={30}
                placeholder="Digite a senha da sala"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 focus:border-indigo-500 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 outline-none"
              />
            </div>
          )}

          {errorMessage && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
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
              disabled={isChecking || code.trim().length !== 6}
              className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold text-xs shadow-sm transition-colors cursor-pointer"
            >
              {isChecking ? 'Verificando...' : needsPassword ? 'Confirmar e entrar' : 'Entrar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
