import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Room, RoomMember, MatchHistoryItem, TimerMode } from '../types';
import { GAME_CATALOG, getGameModule } from '../games/registry';
import { TIMER_MODE_CONFIG, TOLERANCE_OPTIONS } from '../games/stopInTimeLogic';
import { AvatarWithFrame } from './AvatarWithFrame';
import { formatRoomCodeDisplay } from '../utils/roomCode';
import { db, handleFirestoreError, OperationType } from '../firebase/config';
import {
  doc,
  collection,
  onSnapshot,
  updateDoc,
  deleteDoc,
  setDoc,
  increment,
} from 'firebase/firestore';
import {
  Crown,
  Users,
  Copy,
  Check,
  Play,
  LogOut,
  UserX,
  Lock,
  Gamepad2,
  Info,
  Timer,
  Crosshair,
} from 'lucide-react';

interface RoomLobbyProps {
  roomId: string;
  onLeave: () => void;
}

export const RoomLobby: React.FC<RoomLobbyProps> = ({ roomId, onLeave }) => {
  const { profile, user, isGuest, addPointsAndStats } = useAuth();
  const [room, setRoom] = useState<Room | null>(null);
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showGamePicker, setShowGamePicker] = useState(false);
  const [kickingUserId, setKickingUserId] = useState<string | null>(null);

  const onLeaveRef = React.useRef(onLeave);
  onLeaveRef.current = onLeave;
  const profileRef = React.useRef(profile);
  profileRef.current = profile;

  // If in guest mode, create simulated room state; otherwise attach Firestore listeners
  useEffect(() => {
    const activeProfile = profileRef.current;
    if (isGuest || !activeProfile) {
      const demoRoom: Room = {
        id: roomId,
        code: roomId,
        name: 'Arena dos Mestres',
        hasPassword: false,
        hostId: activeProfile?.uid || 'guest',
        hostName: activeProfile?.displayName || 'Você',
        maxPlayers: 4,
        playerCount: 2,
        status: 'waiting',
        selectedGameId: 'stop-in-time',
        timerMode: 'hidden',
        toleranceSeconds: 0.05,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const demoMembers: RoomMember[] = [
        {
          userId: activeProfile?.uid || 'guest',
          username: activeProfile?.username || 'você',
          displayName: activeProfile?.displayName || 'Você',
          avatarUrl: activeProfile?.avatarUrl || '',
          avatarFrame: activeProfile?.avatarFrame || 'bronze',
          level: activeProfile?.level || 1,
          isHost: true,
          status: 'ready',
          joinedAt: new Date().toISOString(),
        },
        {
          userId: 'simulated_player_2',
          username: 'cronos_bot',
          displayName: 'Duelista Fantasma',
          avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=phantom',
          avatarFrame: 'silver',
          level: 7,
          isHost: false,
          status: 'ready',
          joinedAt: new Date().toISOString(),
        },
      ];
      setRoom((prev) => (prev && prev.id === roomId ? prev : demoRoom));
      setMembers((prev) => (prev.length > 0 ? prev : demoMembers));
      setLoading(false);
      return;
    }

    // Real Firestore Room Listener
    const roomRef = doc(db, 'rooms', roomId);
    const unsubRoom = onSnapshot(
      roomRef,
      (docSnap) => {
        if (docSnap.exists()) {
          setRoom(docSnap.data() as Room);
        } else {
          // Room deleted or closed
          onLeaveRef.current();
        }
        setLoading(false);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `rooms/${roomId}`);
      }
    );

    // Real Firestore Room Members Subcollection Listener
    const membersRef = collection(db, 'rooms', roomId, 'members');
    const unsubMembers = onSnapshot(
      membersRef,
      (querySnap) => {
        const playerList = querySnap.docs.map((d) => d.data() as RoomMember);
        // Sort so host is first
        playerList.sort((a, b) => (b.isHost ? 1 : 0) - (a.isHost ? 1 : 0));
        setMembers(playerList);

        // Check if current user is still in the room (not kicked)
        const amIMember = playerList.some((m) => m.userId === activeProfile.uid);
        if (!amIMember && querySnap.docs.length > 0) {
          onLeaveRef.current();
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `rooms/${roomId}/members`);
      }
    );

    return () => {
      unsubRoom();
      unsubMembers();
    };
  }, [roomId, profile?.uid, isGuest]);

  const isHost = Boolean(room && profile && room.hostId === profile.uid);
  const myMember = members.find((m) => m.userId === profile?.uid);
  const selectedGame = getGameModule(room?.selectedGameId || 'reaction-duel');

  const copyCode = () => {
    if (!room) return;
    navigator.clipboard.writeText(room.code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const toggleReady = async () => {
    if (!profile || !myMember || !room) return;
    const newStatus = myMember.status === 'ready' ? 'not_ready' : 'ready';

    if (isGuest) {
      setMembers((prev) =>
        prev.map((m) => (m.userId === profile.uid ? { ...m, status: newStatus } : m))
      );
      return;
    }

    try {
      await updateDoc(doc(db, 'rooms', room.id, 'members', profile.uid), {
        status: newStatus,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `rooms/${room.id}/members/${profile.uid}`);
    }
  };

  const handleKickPlayer = async (targetUid: string) => {
    if (!room || !isHost || targetUid === profile?.uid) return;

    if (isGuest) {
      setMembers((prev) => prev.filter((m) => m.userId !== targetUid));
      setKickingUserId(null);
      return;
    }

    try {
      await deleteDoc(doc(db, 'rooms', room.id, 'members', targetUid));
      await updateDoc(doc(db, 'rooms', room.id), {
        playerCount: increment(-1),
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `rooms/${room.id}/members/${targetUid}`);
    } finally {
      setKickingUserId(null);
    }
  };

  const handleChangeGame = async (gameId: string) => {
    if (!room || !isHost) return;
    if (isGuest) {
      setRoom({ ...room, selectedGameId: gameId });
      setShowGamePicker(false);
      return;
    }

    try {
      await updateDoc(doc(db, 'rooms', room.id), {
        selectedGameId: gameId,
        updatedAt: new Date().toISOString(),
      });
      setShowGamePicker(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `rooms/${room.id}`);
    }
  };

  const handleChangeTimerMode = async (mode: TimerMode) => {
    if (!room || !isHost) return;
    if (isGuest) {
      setRoom({ ...room, timerMode: mode });
      return;
    }
    try {
      await updateDoc(doc(db, 'rooms', room.id), {
        timerMode: mode,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `rooms/${room.id}`);
    }
  };

  const handleChangeTolerance = async (tolerance: number) => {
    if (!room || !isHost) return;
    if (isGuest) {
      setRoom({ ...room, toleranceSeconds: tolerance });
      return;
    }
    try {
      await updateDoc(doc(db, 'rooms', room.id), {
        toleranceSeconds: tolerance,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `rooms/${room.id}`);
    }
  };

  const handleStartGame = async () => {
    if (!room || !isHost) return;

    if (isGuest) {
      setRoom({ ...room, status: 'in_game' });
      return;
    }

    try {
      // Clear any previous match state doc so the new game starts cleanly
      try {
        await deleteDoc(doc(db, 'rooms', room.id, 'matches', 'current'));
      } catch {
        // Ignore if doc does not exist
      }
      await updateDoc(doc(db, 'rooms', room.id), {
        status: 'in_game',
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `rooms/${room.id}`);
    }
  };

  const handleFinishMatch = async (results: {
    winnerUid: string;
    scores: Record<string, number>;
    pointsByUid?: Record<string, number>;
    hitsByUid?: Record<string, number>;
  }) => {
    if (!room || !profile) return;

    const winnerMember = members.find((m) => m.userId === results.winnerUid);
    const iWon = results.winnerUid === profile.uid;
    const myScore = results.scores[profile.uid] || 0;
    const myHits = results.hitsByUid ? results.hitsByUid[profile.uid] || 0 : myScore > 0 ? 1 : 0;

    // Award points and update stats for current player (respecting training mode 0 XP)
    const pointsAward = results.pointsByUid
      ? results.pointsByUid[profile.uid] ?? 0
      : iWon
      ? 140
      : 35;

    await addPointsAndStats(pointsAward, iWon, myHits);

    // Save match record in /matchHistory
    const matchRecord: MatchHistoryItem = {
      matchId: `${room.id}_${Date.now()}`,
      roomId: room.id,
      gameId: room.selectedGameId,
      gameTitle: selectedGame?.title || 'Duelo Multiplayer',
      winnerUid: results.winnerUid,
      winnerName: winnerMember?.displayName || 'Vencedor',
      playerUids: members.map((m) => m.userId),
      playerSummary: members.map((m) => ({
        uid: m.userId,
        displayName: m.displayName,
        username: m.username,
        avatarFrame: m.avatarFrame,
        score: results.scores[m.userId] || 0,
        isWinner: m.userId === results.winnerUid,
        pointsEarned: results.pointsByUid
          ? results.pointsByUid[m.userId] ?? 0
          : m.userId === results.winnerUid
          ? 140
          : 35,
      })),
      createdAt: new Date().toISOString(),
    };

    if (!isGuest && isHost) {
      try {
        await setDoc(doc(db, 'matchHistory', matchRecord.matchId), matchRecord);
      } catch (err) {
        console.warn('Could not save match history:', err);
      }
    }
  };

  const handleExitGameToLobby = async () => {
    if (!room) return;
    if (isGuest) {
      setRoom({ ...room, status: 'waiting' });
      return;
    }
    if (isHost) {
      try {
        await updateDoc(doc(db, 'rooms', room.id), {
          status: 'waiting',
          updatedAt: new Date().toISOString(),
        });
      } catch (err) {
        console.warn('Exit game error:', err);
      }
    }
  };

  const handleLeaveRoom = async () => {
    if (!room || !profile) {
      onLeave();
      return;
    }

    if (isGuest) {
      onLeave();
      return;
    }

    try {
      // If host leaves, close the room
      if (isHost) {
        await updateDoc(doc(db, 'rooms', room.id), {
          status: 'closed',
          updatedAt: new Date().toISOString(),
        });
      } else {
        // Remove member document
        await deleteDoc(doc(db, 'rooms', room.id, 'members', profile.uid));
        await updateDoc(doc(db, 'rooms', room.id), {
          playerCount: increment(-1),
          updatedAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      console.warn('Error leaving room:', err);
    } finally {
      onLeave();
    }
  };

  if (loading || !room) {
    return (
      <div className="w-full max-w-4xl mx-auto py-20 text-center space-y-4">
        <div className="w-10 h-10 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-sm text-zinc-400">Conectando ao lobby da sala...</p>
      </div>
    );
  }

  // Active Game State: Render the Pluggable Game Module!
  if (room.status === 'in_game' && selectedGame?.component && profile) {
    const GameComponent = selectedGame.component;
    return (
      <GameComponent
        room={room}
        members={members}
        currentUser={profile}
        isHost={isHost}
        onFinishMatch={handleFinishMatch}
        onExitGame={handleExitGameToLobby}
      />
    );
  }

  const allReady = members.length >= 1 && members.every((m) => m.status === 'ready');

  return (
    <div className="w-full max-w-5xl mx-auto space-y-6 animate-in fade-in duration-300">
      {/* Lobby Header Card */}
      <div className="bg-zinc-900/90 border border-zinc-800 rounded-3xl p-5 sm:p-7 shadow-xl backdrop-blur-xl space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-zinc-800">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <h1 className="text-xl sm:text-2xl font-black text-zinc-100 tracking-tight">
                {room.name}
              </h1>
              {room.hasPassword && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-400 border border-amber-500/20 text-[10px] font-bold">
                  <Lock className="w-3 h-3" /> Protegida
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-400">
              Host: <span className="text-zinc-200 font-semibold">{room.hostName}</span> • Limite de {room.maxPlayers} jogadores
            </p>
          </div>

          {/* Room Code Badge with One-Click Copy */}
          <div className="flex items-center gap-2 self-start sm:self-center">
            <div className="flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-zinc-950 border border-zinc-800">
              <span className="text-[11px] uppercase font-semibold text-zinc-500 tracking-wider">
                Código:
              </span>
              <span className="font-mono text-base font-extrabold text-emerald-400 tracking-wider">
                {formatRoomCodeDisplay(room.code)}
              </span>
              <button
                onClick={copyCode}
                className="p-1 rounded-lg text-zinc-400 hover:text-emerald-400 hover:bg-zinc-800 transition-colors ml-1"
                title="Copiar Código"
              >
                {copiedCode ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>

            <button
              onClick={handleLeaveRoom}
              className="flex items-center gap-1.5 px-3 py-2 rounded-2xl border border-zinc-700 bg-zinc-800/80 hover:bg-rose-500/10 hover:border-rose-500/40 hover:text-rose-400 text-xs font-semibold text-zinc-300 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" /> Sair
            </button>
          </div>
        </div>

        {/* Selected Game Banner */}
        <div className="relative overflow-hidden bg-gradient-to-r from-zinc-950 via-zinc-900 to-zinc-950 border border-zinc-800 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-3xl shadow-inner shrink-0">
              {selectedGame?.icon}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase font-bold tracking-widest text-emerald-400">
                  Jogo Selecionado
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 font-mono">
                  {selectedGame?.difficulty}
                </span>
              </div>
              <h3 className="text-lg font-bold text-zinc-100">{selectedGame?.title}</h3>
              <p className="text-xs text-zinc-400 max-w-lg mt-0.5">{selectedGame?.description}</p>
            </div>
          </div>

          {isHost && (
            <button
              onClick={() => setShowGamePicker(true)}
              className="px-3.5 py-2 rounded-xl border border-zinc-700 bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-zinc-200 transition-all shrink-0 flex items-center gap-1.5"
            >
              <Gamepad2 className="w-3.5 h-3.5 text-emerald-400" /> Trocar Jogo
            </button>
          )}
        </div>

        {/* Room Game Rules Config: Timer Mode & Tolerance */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          {/* Timer Mode */}
          <div className="p-4 rounded-2xl bg-zinc-950/60 border border-zinc-800/80 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                <Timer className="w-3.5 h-3.5 text-emerald-400" /> Modo do Cronômetro
              </span>
              {!isHost && (
                <span className="text-[10px] text-zinc-500">Definido pelo anfitrião</span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(['hidden', 'hide_after_05s', 'visible'] as TimerMode[]).map((mode) => {
                const active = (room.timerMode || 'hidden') === mode;
                const info = TIMER_MODE_CONFIG[mode];
                return (
                  <button
                    key={mode}
                    type="button"
                    disabled={!isHost}
                    onClick={() => handleChangeTimerMode(mode)}
                    className={`py-2 px-2 rounded-xl border text-[11px] font-bold transition-all text-center ${
                      active
                        ? 'bg-emerald-500/15 border-emerald-400 text-emerald-300'
                        : 'bg-zinc-900/70 border-zinc-800 text-zinc-400'
                    } ${isHost ? 'hover:border-zinc-700 cursor-pointer' : 'cursor-default opacity-80'}`}
                  >
                    {info.label}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-zinc-400">
              {TIMER_MODE_CONFIG[room.timerMode || 'hidden'].shortDesc}
            </p>
          </div>

          {/* Tolerance */}
          <div className="p-4 rounded-2xl bg-zinc-950/60 border border-zinc-800/80 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                <Crosshair className="w-3.5 h-3.5 text-emerald-400" /> Margem de Acerto
              </span>
              <span className="text-xs font-mono font-bold text-emerald-400">
                ±{(room.toleranceSeconds ?? 0.05).toFixed(2).replace('.', ',')}s
              </span>
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {TOLERANCE_OPTIONS.map((tol) => {
                const active = (room.toleranceSeconds ?? 0.05) === tol;
                return (
                  <button
                    key={tol}
                    type="button"
                    disabled={!isHost}
                    onClick={() => handleChangeTolerance(tol)}
                    className={`py-2 rounded-xl border text-[11px] font-mono font-bold transition-all ${
                      active
                        ? 'bg-emerald-500/15 border-emerald-400 text-emerald-300'
                        : 'bg-zinc-900/70 border-zinc-800 text-zinc-400'
                    } ${isHost ? 'hover:border-zinc-700 cursor-pointer' : 'cursor-default opacity-80'}`}
                  >
                    ±{tol.toFixed(2).replace('.', ',')}s
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-zinc-400">
              Define o quanto o jogador pode desviar do tempo alvo para ser considerado acerto.
            </p>
          </div>
        </div>
      </div>

      {/* Players in Lobby Grid */}
      <div className="bg-zinc-900/90 border border-zinc-800 rounded-3xl p-5 sm:p-7 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-bold text-zinc-200 uppercase tracking-wider">
              Jogadores no Lobby ({members.length}/{room.maxPlayers})
            </h2>
          </div>
          <span className="text-xs text-zinc-400">
            {allReady ? 'Todos estão prontos para o duelo!' : 'Aguardando jogadores ficarem prontos...'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3.5">
          {members.map((member) => {
            const isMemberHost = member.isHost;
            const isMe = member.userId === profile?.uid;
            const isReady = member.status === 'ready';

            return (
              <div
                key={member.userId}
                className={`relative p-4 rounded-2xl border flex items-center justify-between transition-all ${
                  isReady
                    ? 'bg-zinc-950/70 border-emerald-500/30 shadow-[0_0_15px_rgba(52,211,153,0.05)]'
                    : 'bg-zinc-950/40 border-zinc-800/80'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <AvatarWithFrame
                    avatarUrl={member.avatarUrl}
                    displayName={member.displayName}
                    frame={member.avatarFrame}
                    level={member.level}
                    size="md"
                    showBadge={true}
                  />

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-bold text-zinc-100 truncate">
                        {member.displayName}
                      </span>
                      {isMemberHost && (
                        <span
                          className="text-amber-400 shrink-0"
                          title="Anfitrião da Sala"
                        >
                          <Crown className="w-3.5 h-3.5 fill-amber-400" />
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-mono text-zinc-400 truncate">@{member.username}</p>
                    <div className="mt-1">
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          isReady
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                            : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                        }`}
                      >
                        {isReady ? <Check className="w-2.5 h-2.5" /> : null}
                        {isReady ? 'PRONTO' : 'PREPARANDO'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Host Controls: Kick Button */}
                {isHost && !isMe && (
                  <button
                    onClick={() => handleKickPlayer(member.userId)}
                    className="p-2 rounded-xl text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                    title={`Expulsar ${member.displayName} da sala`}
                  >
                    <UserX className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })}

          {/* Empty Slots */}
          {Array.from({ length: Math.max(0, room.maxPlayers - members.length) }).map((_, idx) => (
            <div
              key={`empty-${idx}`}
              className="p-4 rounded-2xl border border-dashed border-zinc-800 bg-zinc-950/20 flex items-center justify-center text-center text-zinc-600 text-xs py-8"
            >
              <span>Vaga Aberta ({idx + members.length + 1})</span>
            </div>
          ))}
        </div>

        {/* Lobby Action Footer */}
        <div className="pt-4 border-t border-zinc-800 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-xs text-zinc-400 flex items-center gap-2">
            <Info className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              {isHost
                ? 'Você é o anfitrião. Inicie a partida quando os jogadores estiverem prontos.'
                : 'Clique em "Estou Pronto" para sinalizar ao anfitrião que você está a postos.'}
            </span>
          </div>

          <div className="flex items-center gap-3 w-full sm:w-auto">
            {/* Player Ready Toggle */}
            <button
              onClick={toggleReady}
              className={`flex-1 sm:flex-none px-5 py-2.5 rounded-xl font-bold text-xs border transition-all ${
                myMember?.status === 'ready'
                  ? 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:bg-zinc-700'
                  : 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/20'
              }`}
            >
              {myMember?.status === 'ready' ? 'Cancelar Pronto' : '✓ Estou Pronto'}
            </button>

            {/* Host Start Game Button */}
            {isHost && (
              <button
                onClick={handleStartGame}
                disabled={!selectedGame?.available}
                className="flex-1 sm:flex-none px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-50 text-zinc-950 font-black text-xs shadow-lg shadow-emerald-500/20 active:scale-98 transition-all flex items-center justify-center gap-2"
              >
                <Play className="w-4 h-4 fill-zinc-950" /> Iniciar Partida
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Modular Game Catalog Selector Modal for Host */}
      {showGamePicker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className="w-full max-w-2xl bg-zinc-900 border border-zinc-800 rounded-3xl shadow-2xl p-6 space-y-4 text-zinc-100 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
              <div className="flex items-center gap-2.5">
                <Gamepad2 className="w-5 h-5 text-emerald-400" />
                <h3 className="text-lg font-bold text-zinc-100">Catálogo de Jogos Plugáveis</h3>
              </div>
              <button
                onClick={() => setShowGamePicker(false)}
                className="text-xs px-2.5 py-1 rounded-lg border border-zinc-700 text-zinc-400 hover:bg-zinc-800"
              >
                Fechar
              </button>
            </div>

            <p className="text-xs text-zinc-400">
              Selecione o minijogo desejado para esta sala. Novos jogos plugáveis são adicionados diretamente sem alterar a estrutura do app.
            </p>

            <div className="grid grid-cols-1 gap-3">
              {GAME_CATALOG.map((g) => (
                <div
                  key={g.id}
                  onClick={() => g.available && handleChangeGame(g.id)}
                  className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                    room.selectedGameId === g.id
                      ? 'bg-emerald-500/10 border-emerald-400 ring-2 ring-emerald-400/20'
                      : g.available
                      ? 'bg-zinc-950/60 border-zinc-800 hover:border-zinc-700 cursor-pointer'
                      : 'bg-zinc-950/20 border-zinc-800/50 opacity-60'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span className="text-3xl shrink-0">{g.icon}</span>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-bold text-zinc-100">{g.title}</h4>
                        {g.available ? (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-semibold">
                            Disponível
                          </span>
                        ) : (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-500 font-semibold">
                            Em Breve (Prompt 2)
                          </span>
                        )}
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 font-mono">
                          {g.difficulty}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 mt-1">{g.tagline}</p>
                      <div className="flex items-center gap-3 text-[11px] text-zinc-500 mt-2 font-mono">
                        <span>👥 {g.minPlayers}-{g.maxPlayers} jogadores</span>
                        <span>⏱️ ~{g.roundDurationSeconds}s por rodada</span>
                      </div>
                    </div>
                  </div>

                  {g.available && (
                    <button
                      onClick={() => handleChangeGame(g.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors shrink-0 ${
                        room.selectedGameId === g.id
                          ? 'bg-emerald-400 text-zinc-950'
                          : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700 border border-zinc-700'
                      }`}
                    >
                      {room.selectedGameId === g.id ? 'Selecionado' : 'Escolher'}
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
