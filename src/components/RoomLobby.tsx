import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { Room, RoomMember, MatchHistoryItem, TimerMode } from '../types';
import { GAME_CATALOG, getGameModule } from '../games/registry';
import { TIMER_MODE_CONFIG, TOLERANCE_OPTIONS } from '../games/stopInTimeLogic';
import { AvatarWithFrame } from './AvatarWithFrame';
import { formatRoomCodeDisplay } from '../utils/roomCode';
import {
  buildRoomMemberPayload,
  shouldLeaveLobbyOnMemberUpdate,
  sortRoomMembers,
  buildInitialStopInTimeMatch,
} from '../utils/roomHelpers';
import { db } from '../firebase/config';
import {
  doc,
  collection,
  onSnapshot,
  updateDoc,
  deleteDoc,
  setDoc,
  getDoc,
  increment,
} from 'firebase/firestore';
import {
  Crown,
  Copy,
  Check,
  Play,
  LogOut,
  UserX,
  Lock,
  Gamepad2,
  AlertCircle,
} from 'lucide-react';

interface RoomLobbyProps {
  roomId: string;
  onLeave: () => void;
}

export const RoomLobby: React.FC<RoomLobbyProps> = ({ roomId, onLeave }) => {
  const { profile, isGuest, addPointsAndStats } = useAuth();
  const [room, setRoom] = useState<Room | null>(null);
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showGamePicker, setShowGamePicker] = useState(false);
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [roomClosedReason, setRoomClosedReason] = useState<string | null>(null);
  const [isTogglingReady, setIsTogglingReady] = useState(false);
  const [isStarting, setIsStarting] = useState(false);

  const onLeaveRef = useRef(onLeave);
  onLeaveRef.current = onLeave;
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const wasMemberRef = useRef(false);
  const autoJoinAttemptedRef = useRef(false);
  const membersLoadedRef = useRef(false);
  const [membersLoaded, setMembersLoaded] = useState(false);

  useEffect(() => {
    wasMemberRef.current = false;
    autoJoinAttemptedRef.current = false;
    membersLoadedRef.current = false;
    setMembersLoaded(false);
    setLobbyError(null);
    setRoomClosedReason(null);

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
      membersLoadedRef.current = true;
      setMembersLoaded(true);
      setLoading(false);
      return;
    }

    const roomRef = doc(db, 'rooms', roomId);
    const unsubRoom = onSnapshot(
      roomRef,
      (docSnap) => {
        if (docSnap.exists()) {
          const data = { ...(docSnap.data() as Room), id: docSnap.id };
          if (data.status === 'closed') {
            setRoomClosedReason('Esta sala foi encerrada pelo anfitrião.');
            setLoading(false);
            return;
          }
          setRoomClosedReason(null);
          setRoom(data);
        } else {
          setRoomClosedReason('Esta sala não foi encontrada ou já foi removida.');
        }
        setLoading(false);
      },
      (error) => {
        console.error('Room listener error:', error);
        setLobbyError('Não foi possível sincronizar os dados da sala.');
        setLoading(false);
      }
    );

    const membersRef = collection(db, 'rooms', roomId, 'members');
    const unsubMembers = onSnapshot(
      membersRef,
      (querySnap) => {
        const playerList = sortRoomMembers(
          querySnap.docs.map((d) => {
            const raw = d.data() as RoomMember;
            return { ...raw, userId: raw.userId || d.id };
          })
        );
        membersLoadedRef.current = true;
        setMembersLoaded(true);
        setMembers(playerList);

        const amIMember = playerList.some((m) => m.userId === activeProfile.uid);
        if (amIMember) {
          wasMemberRef.current = true;
        } else if (
          !querySnap.metadata.hasPendingWrites &&
          shouldLeaveLobbyOnMemberUpdate(
            wasMemberRef.current,
            amIMember,
            querySnap.docs.length
          )
        ) {
          setRoomClosedReason('Você foi removido da sala pelo anfitrião.');
        }
      },
      (error) => {
        console.error('Members listener error:', error);
        membersLoadedRef.current = true;
        setMembersLoaded(true);
        setLobbyError('Erro ao carregar a lista de jogadores da sala.');
      }
    );

    return () => {
      unsubRoom();
      unsubMembers();
    };
  }, [roomId, profile?.uid, isGuest]);

  // Safety net: if user entered an open room (or via ?room=CODE link) without a member doc yet, register them
  useEffect(() => {
    if (isGuest || !profile || !room) return;
    if (!membersLoadedRef.current) return;

    const amIMember = members.some((m) => m.userId === profile.uid);
    if (amIMember || wasMemberRef.current || autoJoinAttemptedRef.current) return;

    if (room.hasPassword && room.hostId !== profile.uid) {
      setLobbyError('Esta sala exige senha. Entre pelo botão "Entrar com código".');
      return;
    }

    if (members.length >= room.maxPlayers && room.hostId !== profile.uid) {
      setLobbyError(`A sala atingiu o limite de ${room.maxPlayers} jogadores.`);
      return;
    }

    autoJoinAttemptedRef.current = true;
    const memberRef = doc(db, 'rooms', room.id, 'members', profile.uid);

    (async () => {
      try {
        const existingSnap = await getDoc(memberRef);
        const payload = buildRoomMemberPayload(
          profile,
          room.hostId,
          existingSnap.exists() ? existingSnap.data() : null
        );
        await setDoc(memberRef, payload);

        if (!existingSnap.exists()) {
          await updateDoc(doc(db, 'rooms', room.id), {
            playerCount: increment(1),
            updatedAt: new Date().toISOString(),
          }).catch(() => {});
        }
      } catch (err) {
        console.error('Auto-join member registration failed:', err);
        setLobbyError('Não foi possível registrar você nesta sala.');
      }
    })();
  }, [isGuest, profile, room, members]);

  // Keep host playerCount synchronized with actual members subcollection length
  useEffect(() => {
    if (isGuest || !room || !profile) return;
    if (room.hostId !== profile.uid) return;
    if (!membersLoadedRef.current || members.length === 0) return;
    if (room.playerCount === members.length) return;

    updateDoc(doc(db, 'rooms', room.id), {
      playerCount: members.length,
      updatedAt: new Date().toISOString(),
    }).catch(() => {});
  }, [isGuest, room, profile, members.length]);

  const isHost = Boolean(room && profile && room.hostId === profile.uid);
  const myMember = members.find((m) => m.userId === profile?.uid);
  const selectedGame = getGameModule(room?.selectedGameId || 'stop-in-time');

  const copyCode = () => {
    if (!room) return;
    navigator.clipboard.writeText(room.code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const toggleReady = async () => {
    if (!profile || !room || isTogglingReady) return;
    setLobbyError(null);

    const newStatus = myMember?.status === 'ready' ? 'not_ready' : 'ready';

    if (isGuest) {
      setMembers((prev) =>
        prev.map((m) => (m.userId === profile.uid ? { ...m, status: newStatus } : m))
      );
      return;
    }

    setIsTogglingReady(true);
    try {
      const memberRef = doc(db, 'rooms', room.id, 'members', profile.uid);
      if (!myMember) {
        const payload = buildRoomMemberPayload(profile, room.hostId, { status: 'ready' });
        await setDoc(memberRef, payload);
      } else {
        await updateDoc(memberRef, {
          status: newStatus,
          lastSeenAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      console.error('Failed to update ready status:', err);
      setLobbyError('Não foi possível atualizar seu status de pronto. Tente novamente.');
    } finally {
      setIsTogglingReady(false);
    }
  };

  const handleKickPlayer = async (targetUid: string) => {
    if (!room || !isHost || targetUid === profile?.uid) return;
    setLobbyError(null);

    if (isGuest) {
      setMembers((prev) => prev.filter((m) => m.userId !== targetUid));
      return;
    }

    try {
      await deleteDoc(doc(db, 'rooms', room.id, 'members', targetUid));
      await updateDoc(doc(db, 'rooms', room.id), {
        playerCount: Math.max(1, members.length - 1),
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error('Failed to kick player:', err);
      setLobbyError('Erro ao expulsar jogador da sala.');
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
      console.error('Failed to change game:', err);
      setLobbyError('Erro ao alterar o jogo da sala.');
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
      console.error('Failed to change timer mode:', err);
      setLobbyError('Erro ao atualizar modo do cronômetro.');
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
      console.error('Failed to change tolerance:', err);
      setLobbyError('Erro ao atualizar margem de acerto.');
    }
  };

  const handleStartGame = async () => {
    if (!room || !isHost || !profile || isStarting) return;
    setLobbyError(null);

    if (isGuest) {
      setRoom({ ...room, status: 'in_game' });
      return;
    }

    setIsStarting(true);
    try {
      // Ensure host member document exists before starting match
      const hostMemberRef = doc(db, 'rooms', room.id, 'members', profile.uid);
      const hostMemberSnap = await getDoc(hostMemberRef);
      if (!hostMemberSnap.exists()) {
        await setDoc(hostMemberRef, buildRoomMemberPayload(profile, room.hostId, { status: 'ready' }));
      }

      const matchRef = doc(db, 'rooms', room.id, 'matches', 'current');
      try {
        await deleteDoc(matchRef);
      } catch {
        // Ignore if previous match doc did not exist
      }

      if ((room.selectedGameId || 'stop-in-time') === 'stop-in-time') {
        const initialMatch = buildInitialStopInTimeMatch(room, members, profile.uid);
        await setDoc(matchRef, initialMatch);
      }

      await updateDoc(doc(db, 'rooms', room.id), {
        status: 'in_game',
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error('Failed to start match:', err);
      setLobbyError('Não foi possível iniciar a partida. Verifique sua conexão e tente novamente.');
    } finally {
      setIsStarting(false);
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

    const pointsAward = results.pointsByUid
      ? results.pointsByUid[profile.uid] ?? 0
      : iWon
      ? 140
      : 35;

    await addPointsAndStats(pointsAward, iWon, myHits);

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
    } else {
      await handleLeaveRoom();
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
      if (isHost) {
        await updateDoc(doc(db, 'rooms', room.id), {
          status: 'closed',
          updatedAt: new Date().toISOString(),
        });
      } else {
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

  if (roomClosedReason) {
    return (
      <div className="py-16 max-w-md mx-auto text-center">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-6 space-y-4">
          <AlertCircle className="w-6 h-6 text-amber-500 mx-auto" />
          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
            {roomClosedReason}
          </p>
          <button
            type="button"
            onClick={onLeave}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
          >
            Voltar para salas
          </button>
        </div>
      </div>
    );
  }

  if (loading || !room) {
    if (!loading && lobbyError) {
      return (
        <div className="py-16 max-w-md mx-auto text-center">
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-6 space-y-4">
            <AlertCircle className="w-6 h-6 text-rose-500 mx-auto" />
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              {lobbyError}
            </p>
            <button
              type="button"
              onClick={onLeave}
              className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              Voltar para salas
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="py-20 text-center space-y-3">
        <div className="w-7 h-7 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-sm text-zinc-500">Conectando ao lobby...</p>
      </div>
    );
  }

  if (room.status === 'in_game' && selectedGame?.component && profile) {
    if (!isGuest && (!membersLoaded || !myMember)) {
      if (membersLoaded && !myMember && lobbyError) {
        return (
          <div className="py-16 max-w-md mx-auto text-center">
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-6 space-y-4">
              <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                {lobbyError}
              </p>
              <button
                type="button"
                onClick={onLeave}
                className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Voltar para salas
              </button>
            </div>
          </div>
        );
      }

      return (
        <div className="py-20 text-center space-y-3">
          <div className="w-7 h-7 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-zinc-500">
            {membersLoaded ? 'Entrando na partida...' : 'Sincronizando jogadores da partida...'}
          </p>
          <button
            type="button"
            onClick={handleLeaveRoom}
            className="mt-2 px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            Sair da sala
          </button>
        </div>
      );
    }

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
    <div className="w-full space-y-6">
      {lobbyError && (
        <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{lobbyError}</span>
          </div>
          <button
            type="button"
            onClick={() => setLobbyError(null)}
            className="font-medium underline cursor-pointer shrink-0"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Room Header Card */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-6 sm:p-7 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-zinc-100 dark:border-zinc-800/80">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-zinc-900 dark:text-zinc-50 tracking-tight">
                {room.name}
              </h1>
              {room.hasPassword && (
                <span title="Sala protegida por senha" className="inline-flex">
                  <Lock className="w-4 h-4 text-amber-500" />
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Anfitrião: <span className="font-medium text-zinc-800 dark:text-zinc-200">{room.hostName}</span>
              <span className="mx-1.5" aria-hidden="true">·</span>
              Limite de {room.maxPlayers} jogadores
            </p>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-center">
            <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
              <span className="text-xs text-zinc-500">Código:</span>
              <span className="font-mono text-sm font-bold text-zinc-900 dark:text-zinc-100 tracking-wider">
                {formatRoomCodeDisplay(room.code)}
              </span>
              <button
                onClick={copyCode}
                className="p-1 rounded-md text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer"
                title="Copiar código"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>

            <button
              onClick={handleLeaveRoom}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-rose-50 dark:hover:bg-rose-500/10 hover:border-rose-200 dark:hover:border-rose-500/30 hover:text-rose-600 dark:hover:text-rose-400 text-xs font-medium text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Sair
            </button>
          </div>
        </div>

        {/* Selected Game Row */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-zinc-100 dark:border-zinc-800/80">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <span className="text-indigo-600 dark:text-indigo-400 font-medium">Jogo selecionado</span>
              <span aria-hidden="true">·</span>
              <span>Dificuldade {selectedGame?.difficulty}</span>
            </div>
            <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              {selectedGame?.title}
            </h3>
            <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-2xl">
              {selectedGame?.description}
            </p>
          </div>

          {isHost && (
            <button
              onClick={() => setShowGamePicker(true)}
              className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-semibold text-zinc-800 dark:text-zinc-200 transition-colors shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Gamepad2 className="w-3.5 h-3.5 text-indigo-500" /> Trocar jogo
            </button>
          )}
        </div>

        {/* Timer Mode & Tolerance Config */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-200">
                Modo do cronômetro
              </span>
              {!isHost && <span className="text-xs text-zinc-500">Definido pelo anfitrião</span>}
            </div>

            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900">
              {(['hidden', 'hide_after_05s', 'visible'] as TimerMode[]).map((mode) => {
                const active = (room.timerMode || 'hidden') === mode;
                const info = TIMER_MODE_CONFIG[mode];
                return (
                  <button
                    key={mode}
                    type="button"
                    disabled={!isHost}
                    onClick={() => handleChangeTimerMode(mode)}
                    className={`py-2 px-2 rounded-lg text-xs font-medium transition-colors text-center ${
                      active
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    } ${isHost ? 'cursor-pointer' : 'cursor-default opacity-80'}`}
                  >
                    {info.label}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {TIMER_MODE_CONFIG[room.timerMode || 'hidden'].shortDesc}
            </p>
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-200">
                Margem de acerto
              </span>
              <span className="text-xs font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                ±{(room.toleranceSeconds ?? 0.05).toFixed(2).replace('.', ',')}s
              </span>
            </div>

            <div className="grid grid-cols-5 gap-1.5 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900">
              {TOLERANCE_OPTIONS.map((tol) => {
                const active = (room.toleranceSeconds ?? 0.05) === tol;
                return (
                  <button
                    key={tol}
                    type="button"
                    disabled={!isHost}
                    onClick={() => handleChangeTolerance(tol)}
                    className={`py-2 rounded-lg text-xs font-mono font-medium transition-colors ${
                      active
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    } ${isHost ? 'cursor-pointer' : 'cursor-default opacity-80'}`}
                  >
                    ±{tol.toFixed(2).replace('.', ',')}s
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Desvio máximo permitido em relação ao tempo alvo.
            </p>
          </div>
        </div>
      </div>

      {/* Players Card */}
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-6 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
            Jogadores no lobby ({members.length}/{room.maxPlayers})
          </h2>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            {allReady ? 'Todos prontos para iniciar' : 'Aguardando jogadores confirmarem'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {members.map((member) => {
            const isMemberHost = member.isHost;
            const isMe = member.userId === profile?.uid;
            const isReady = member.status === 'ready';

            return (
              <div
                key={member.userId}
                className="p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 flex items-center justify-between gap-3"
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
                      <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {member.displayName}
                      </span>
                      {isMemberHost && (
                        <span title="Anfitrião" className="inline-flex shrink-0">
                          <Crown className="w-3.5 h-3.5 text-amber-500" />
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-mono text-zinc-500 dark:text-zinc-400 truncate">
                      @{member.username}
                    </p>
                    <span
                      className={`text-[11px] font-medium mt-0.5 inline-block ${
                        isReady
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {isReady ? 'Pronto' : 'Preparando'}
                    </span>
                  </div>
                </div>

                {isHost && !isMe && (
                  <button
                    onClick={() => handleKickPlayer(member.userId)}
                    className="p-2 rounded-lg text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                    title={`Expulsar ${member.displayName}`}
                  >
                    <UserX className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })}

          {Array.from({ length: Math.max(0, room.maxPlayers - members.length) }).map((_, idx) => (
            <div
              key={`empty-${idx}`}
              className="p-4 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 flex items-center justify-center text-zinc-400 dark:text-zinc-600 text-xs py-7"
            >
              Vaga aberta ({idx + members.length + 1})
            </div>
          ))}
        </div>

        {/* Lobby Footer */}
        <div className="pt-5 border-t border-zinc-100 dark:border-zinc-800/80 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {isHost
              ? 'Você é o anfitrião. Inicie a partida quando estiver tudo pronto.'
              : 'Confirme quando estiver pronto para o anfitrião iniciar.'}
          </p>

          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={toggleReady}
              disabled={isTogglingReady}
              className={`flex-1 sm:flex-none px-4 py-2.5 rounded-xl font-medium text-sm border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                myMember?.status === 'ready'
                  ? 'border-zinc-200 dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800'
                  : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
              }`}
            >
              {isTogglingReady
                ? 'Salvando...'
                : myMember?.status === 'ready'
                ? 'Cancelar pronto'
                : 'Estou pronto'}
            </button>

            {isHost && (
              <button
                type="button"
                onClick={handleStartGame}
                disabled={!selectedGame?.available || isStarting}
                className="flex-1 sm:flex-none px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold text-sm shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-white" />{' '}
                {isStarting ? 'Iniciando...' : 'Iniciar partida'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Game Picker Modal */}
      {showGamePicker && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-xl bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-xl p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-100 dark:border-zinc-800">
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Escolher jogo da sala
              </h3>
              <button
                onClick={() => setShowGamePicker(false)}
                className="text-xs px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Fechar
              </button>
            </div>

            <div className="space-y-2.5">
              {GAME_CATALOG.map((g) => (
                <div
                  key={g.id}
                  onClick={() => g.available && handleChangeGame(g.id)}
                  className={`p-4 rounded-xl border transition-colors flex items-center justify-between gap-4 ${
                    room.selectedGameId === g.id
                      ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-500/10'
                      : g.available
                      ? 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 cursor-pointer'
                      : 'border-zinc-200 dark:border-zinc-800 opacity-50'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                        {g.title}
                      </h4>
                      <span className="text-xs text-zinc-500">
                        {g.available ? '· Disponível' : '· Em breve'}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">{g.tagline}</p>
                  </div>

                  {g.available && (
                    <button
                      onClick={() => handleChangeGame(g.id)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold shrink-0 cursor-pointer ${
                        room.selectedGameId === g.id
                          ? 'bg-indigo-600 text-white'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200'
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
