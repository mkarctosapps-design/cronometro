import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Room } from '../types';
import { getGameModule } from '../games/registry';
import { db, handleFirestoreError, OperationType } from '../firebase/config';
import { collection, query, where, limit, onSnapshot, getDocs } from 'firebase/firestore';
import { formatRoomCodeDisplay } from '../utils/roomCode';
import {
  Users,
  PlusCircle,
  LogIn,
  Lock,
  Gamepad2,
  Search,
  RefreshCw,
  Sparkles,
  Play,
  ArrowRight,
  Shield,
} from 'lucide-react';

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
  const { profile, isGuest } = useAuth();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isGuest) {
      // Demo active rooms for guest mode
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

    // Real-time listener for open rooms
    try {
      const q = query(
        collection(db, 'rooms'),
        where('status', 'in', ['waiting', 'in_game']),
        limit(20)
      );

      const unsubscribe = onSnapshot(
        q,
        (snapshot) => {
          const roomDocs = snapshot.docs.map((doc) => doc.data() as Room);
          // Sort by latest updated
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

  const filteredRooms = rooms.filter((r) => {
    const term = searchTerm.toLowerCase();
    return (
      r.name.toLowerCase().includes(term) ||
      r.code.toLowerCase().includes(term) ||
      r.hostName.toLowerCase().includes(term)
    );
  });

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 animate-in fade-in duration-300">
      {/* Top Action Bar */}
      <div className="bg-zinc-900/90 border border-zinc-800 rounded-3xl p-5 sm:p-7 shadow-xl backdrop-blur-xl flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-zinc-100 tracking-tight flex items-center gap-2">
            <Users className="w-6 h-6 text-emerald-400" /> Salas Multiplayer
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Entre em um lobby aberto ou crie sua própria sala com senha e regras personalizadas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => onJoinRoomClick()}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-zinc-700 bg-zinc-800/80 hover:bg-zinc-700 text-zinc-200 text-xs font-bold transition-colors"
          >
            <LogIn className="w-4 h-4 text-emerald-400" /> Entrar com Código
          </button>

          <button
            onClick={onCreateRoomClick}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-zinc-950 text-xs font-black shadow-lg shadow-emerald-500/20 active:scale-98 transition-all"
          >
            <PlusCircle className="w-4 h-4" /> Criar Nova Sala
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar sala por nome, anfitrião ou código..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-zinc-900/80 border border-zinc-800 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-emerald-500 transition-all"
          />
        </div>
      </div>

      {/* Rooms Grid */}
      {loading ? (
        <div className="py-20 text-center space-y-3">
          <div className="w-8 h-8 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-zinc-500">Sincronizando salas disponíveis...</p>
        </div>
      ) : filteredRooms.length === 0 ? (
        <div className="bg-zinc-900/60 border border-zinc-800/80 rounded-3xl p-10 text-center space-y-4">
          <div className="w-16 h-16 rounded-2xl bg-zinc-800/80 flex items-center justify-center mx-auto text-zinc-500">
            <Gamepad2 className="w-8 h-8" />
          </div>
          <div>
            <h3 className="text-base font-bold text-zinc-200">Nenhuma sala aberta no momento</h3>
            <p className="text-xs text-zinc-500 max-w-sm mx-auto mt-1">
              Seja o pioneiro! Crie uma sala, compartilhe o código com amigos e comece a duelar.
            </p>
          </div>
          <button
            onClick={onCreateRoomClick}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs transition-colors"
          >
            <PlusCircle className="w-4 h-4" /> Criar Sala Agora
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredRooms.map((room) => {
            const game = getGameModule(room.selectedGameId);
            const isFull = room.playerCount >= room.maxPlayers;

            return (
              <div
                key={room.id}
                className="bg-zinc-900/90 border border-zinc-800 hover:border-zinc-700/80 rounded-2xl p-4 sm:p-5 flex flex-col justify-between transition-all group hover:shadow-lg hover:shadow-emerald-500/5 space-y-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-zinc-100 group-hover:text-emerald-400 transition-colors">
                          {room.name}
                        </h3>
                        {room.hasPassword && (
                          <span
                            className="text-amber-400"
                            title="Protegida por senha"
                          >
                            <Lock className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-400">
                        Anfitrião: <span className="text-zinc-300 font-medium">{room.hostName}</span>
                      </p>
                    </div>

                    {/* Room Code Pill */}
                    <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-zinc-950 border border-zinc-800 text-emerald-400 shrink-0">
                      {formatRoomCodeDisplay(room.code)}
                    </span>
                  </div>

                  {/* Game & Status Info */}
                  <div className="flex items-center gap-2 pt-3">
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-950 border border-zinc-800 text-xs text-zinc-300">
                      <span>{game?.icon || '🎮'}</span>
                      <span className="font-medium truncate">{game?.title || 'Minijogo'}</span>
                    </div>

                    <span
                      className={`text-[10px] font-bold px-2 py-1 rounded-lg uppercase tracking-wider ${
                        room.status === 'in_game'
                          ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                          : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                      }`}
                    >
                      {room.status === 'in_game' ? 'Partida em Andamento' : 'Lobby Aberto'}
                    </span>
                  </div>
                </div>

                {/* Footer with capacity and Join Button */}
                <div className="flex items-center justify-between pt-2 border-t border-zinc-800/80">
                  <div className="flex items-center gap-1.5 text-xs text-zinc-400">
                    <Users className="w-3.5 h-3.5" />
                    <span>
                      <strong className="text-zinc-200 font-mono">{room.playerCount}</strong>/
                      <span className="font-mono">{room.maxPlayers}</span> jogadores
                    </span>
                  </div>

                  <button
                    onClick={() => {
                      if (room.hasPassword) {
                        onJoinRoomClick(room.code);
                      } else {
                        onSelectRoom(room.code);
                      }
                    }}
                    disabled={isFull && room.status === 'in_game'}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                      isFull
                        ? 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                        : 'bg-emerald-500 hover:bg-emerald-400 text-zinc-950 shadow-sm'
                    }`}
                  >
                    {isFull ? (
                      'Sala Cheia'
                    ) : (
                      <>
                        Entrar na Sala <ArrowRight className="w-3.5 h-3.5" />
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
