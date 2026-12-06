import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Room } from '../types';
import { getGameModule } from '../games/registry';
import { db } from '../firebase/config';
import {
  collection,
  query,
  where,
  limit,
  onSnapshot,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  increment,
} from 'firebase/firestore';
import { formatRoomCodeDisplay } from '../utils/roomCode';
import { buildRoomMemberPayload } from '../utils/roomHelpers';
import { Plus, LogIn, Lock, Search, ArrowRight, Gamepad2, AlertCircle } from 'lucide-react';

interface RoomsListProps {
  onCreateRoomClick: () => void;
  onJoinRoomClick: (code?: string) => void;
  onSelectRoom: (roomId: string) => void;
}

export const RoomsList: React.FC<RoomsListProps> = ({
  onCreateRoomClick,
  onJoinRoomClick,
  onSelectRoom,
}) => {
  const { isGuest, profile } = useAuth();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const [joiningRoomId, setJoiningRoomId] = useState<string | null>(null);
  const [joinError, setJoinError] = useState<string | null>(null);

  useEffect(() => {
    if (isGuest) {
      setRooms([
        {
          id: 'TDL789',
          code: 'TDL789',
          name: 'Arena dos Reflexos Rápidos',
          hasPassword: false,
          hostId: 'host_demo',
          hostName: 'Mestre Cronos',
          maxPlayers: 4,
          playerCount: 2,
          status: 'waiting',
          selectedGameId: 'stop-in-time',
          timerMode: 'hidden',
          toleranceSeconds: 0.05,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
        {
          id: 'PRO456',
          code: 'PRO456',
          name: 'Duelo dos Campeões (VIP)',
          hasPassword: true,
          hostId: 'host_vip',
          hostName: 'Valkíria Ninja',
          maxPlayers: 2,
          playerCount: 1,
          status: 'waiting',
          selectedGameId: 'stop-in-time',
          timerMode: 'hide_after_05s',
          toleranceSeconds: 0.05,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ]);
      setLoading(false);
      return;
    }

    try {
      const q = query(
        collection(db, 'rooms'),
        where('status', 'in', ['waiting', 'in_game']),
        limit(20)
      );

      const unsubscribe = onSnapshot(
        q,
        (snapshot) => {
          const roomDocs = snapshot.docs.map((docSnap) => ({
            ...(docSnap.data() as Room),
            id: docSnap.id,
          }));
          roomDocs.sort(
            (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
          );
          setRooms(roomDocs);
          setLoading(false);
        },
        (error) => {
          console.warn('Rooms list listener error:', error);
          setLoading(false);
        }
      );

      return () => unsubscribe();
    } catch (err) {
      console.warn('Error setting up rooms listener:', err);
      setLoading(false);
    }
  }, [isGuest]);

  const handleEnterRoom = async (room: Room) => {
    setJoinError(null);

    if (room.hasPassword) {
      onJoinRoomClick(room.code);
      return;
    }

    if (isGuest || !profile) {
      onSelectRoom(room.code);
      return;
    }

    setJoiningRoomId(room.id);
    try {
      const roomRef = doc(db, 'rooms', room.id);
      const roomSnap = await getDoc(roomRef);

      if (!roomSnap.exists() || roomSnap.data()?.status === 'closed') {
        setRooms((prev) => prev.filter((item) => item.id !== room.id));
        setJoinError(`A sala "${room.name}" já foi encerrada ou não existe mais.`);
        setJoiningRoomId(null);
        return;
      }

      const liveRoom = { ...(roomSnap.data() as Room), id: roomSnap.id };
      if (liveRoom.hasPassword) {
        setJoiningRoomId(null);
        onJoinRoomClick(liveRoom.code);
        return;
      }

      const memberRef = doc(db, 'rooms', liveRoom.id, 'members', profile.uid);
      const memberSnap = await getDoc(memberRef);

      if (!memberSnap.exists() && liveRoom.playerCount >= liveRoom.maxPlayers) {
        setJoinError(`A sala "${liveRoom.name}" atingiu o limite de ${liveRoom.maxPlayers} jogadores.`);
        setJoiningRoomId(null);
        return;
      }

      const memberPayload = buildRoomMemberPayload(
        profile,
        liveRoom.hostId,
        memberSnap.exists() ? memberSnap.data() : null
      );

      await setDoc(memberRef, memberPayload);

      if (!memberSnap.exists()) {
        try {
          await updateDoc(roomRef, {
            playerCount: increment(1),
            updatedAt: new Date().toISOString(),
          });
        } catch {
          // Non-critical if count update is restricted
        }
      }

      onSelectRoom(liveRoom.id);
    } catch (err) {
      console.error('Error joining open room:', err);
      setJoinError('Não foi possível entrar na sala agora. Tente novamente.');
    } finally {
      setJoiningRoomId(null);
    }
  };

  const filteredRooms = rooms.filter((r) => {
    const term = searchTerm.toLowerCase();
    return (
      r.name.toLowerCase().includes(term) ||
      r.code.toLowerCase().includes(term) ||
      r.hostName.toLowerCase().includes(term)
    );
  });

  return (
    <div className="w-full space-y-6">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-zinc-200 dark:border-zinc-800/80">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Salas multiplayer
          </h1>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Entre em uma sala aberta ou crie seu próprio lobby com código e regras personalizadas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            onClick={() => onJoinRoomClick()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] hover:bg-zinc-50 dark:hover:bg-zinc-900 text-zinc-800 dark:text-zinc-200 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogIn className="w-4 h-4 text-zinc-500" /> Entrar com código
          </button>

          <button
            onClick={onCreateRoomClick}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Criar nova sala
          </button>
        </div>
      </div>

      {joinError && (
        <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{joinError}</span>
          </div>
          <button
            type="button"
            onClick={() => setJoinError(null)}
            className="font-medium underline cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          placeholder="Buscar por nome, anfitrião ou código..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 outline-none focus:border-indigo-500 transition-colors"
        />
      </div>

      {/* Rooms Grid */}
      {loading ? (
        <div className="py-16 text-center space-y-3">
          <div className="w-7 h-7 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-zinc-500">Carregando salas disponíveis...</p>
        </div>
      ) : filteredRooms.length === 0 ? (
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center mx-auto text-zinc-400">
            <Gamepad2 className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Nenhuma sala aberta no momento
            </h3>
            <p className="text-sm text-zinc-500 max-w-sm mx-auto">
              Crie uma sala agora e compartilhe o código com seus amigos para iniciar o duelo.
            </p>
          </div>
          <button
            onClick={onCreateRoomClick}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Criar sala agora
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredRooms.map((room) => {
            const game = getGameModule(room.selectedGameId);
            const isFull = room.playerCount >= room.maxPlayers;
            const isJoiningThis = joiningRoomId === room.id;

            return (
              <div
                key={room.id}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] hover:border-zinc-300 dark:hover:border-zinc-700 p-5 flex flex-col justify-between gap-5 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {room.name}
                        </h3>
                        {room.hasPassword && (
                          <span title="Protegida por senha" className="text-amber-500 shrink-0">
                            <Lock className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Anfitrião: <span className="text-zinc-700 dark:text-zinc-300 font-medium">{room.hostName}</span>
                      </p>
                    </div>

                    <span className="font-mono text-xs font-semibold text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-900 px-2.5 py-1 rounded-lg shrink-0">
                      {formatRoomCodeDisplay(room.code)}
                    </span>
                  </div>

                  {/* Unboxed Metadata */}
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">
                      {game?.title || 'Minijogo'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        room.status === 'in_game'
                          ? 'text-amber-600 dark:text-amber-400 font-medium'
                          : 'text-emerald-600 dark:text-emerald-400 font-medium'
                      }
                    >
                      {room.status === 'in_game' ? 'Partida em andamento' : 'Lobby aberto'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-4 border-t border-zinc-100 dark:border-zinc-800/80">
                  <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                    <strong className="text-zinc-900 dark:text-zinc-100 font-mono">
                      {room.playerCount}
                    </strong>
                    /{room.maxPlayers} jogadores
                  </span>

                  <button
                    onClick={() => handleEnterRoom(room)}
                    disabled={isJoiningThis || (isFull && room.status === 'in_game')}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                      isFull && room.status === 'in_game'
                        ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-400 cursor-not-allowed'
                        : 'bg-zinc-900 hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-200 text-white dark:text-zinc-950 cursor-pointer disabled:opacity-60'
                    }`}
                  >
                    {isJoiningThis ? (
                      'Entrando...'
                    ) : isFull && room.status === 'in_game' ? (
                      'Sala cheia'
                    ) : (
                      <>
                        Entrar na sala <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
