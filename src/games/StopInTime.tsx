import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { GameModuleProps, TimerMode } from '../types';
import { AvatarWithFrame } from '../components/AvatarWithFrame';
import { db } from '../firebase/config';
import {
  doc,
  setDoc,
  updateDoc,
  onSnapshot,
  serverTimestamp,
  getDocFromServer,
  Timestamp,
} from 'firebase/firestore';
import {
  TIMER_MODE_CONFIG,
  TurnPlayResult,
  DoubtResolution,
  generateRoundTargetSeconds,
  shouldShowTimerDisplay,
  evaluateStopResult,
  validateServerTiming,
  resolveDoubt,
  getNextActivePlayerIndex,
  determineWinner,
  calculateStopInTimePoints,
  formatSignedDiff,
} from './stopInTimeLogic';
import {
  Timer,
  Play,
  Square,
  AlertOctagon,
  Trophy,
  RefreshCw,
  ArrowLeft,
  EyeOff,
  Eye,
  ShieldCheck,
  ShieldAlert,
  WifiOff,
  Skull,
  Sparkles,
  CheckCircle2,
  XCircle,
  Target,
} from 'lucide-react';

interface MatchEvent {
  id: string;
  type: 'play' | 'doubt_success' | 'doubt_fail' | 'timeout' | 'rematch';
  title: string;
  message: string;
  eliminatedUid?: string;
}

interface StopInTimeMatchState {
  matchId: string;
  gameId: string;
  phase: 'waiting_turn' | 'running_turn' | 'finished';
  roundNumber: number;
  targetSeconds: number;
  toleranceSeconds: number;
  timerMode: TimerMode;
  playerOrder: string[];
  eliminatedUids: string[];
  currentTurnIndex: number;
  activePlayerUid: string;
  activeTurnId?: string;
  turnDeadlineMs: number;
  lastResult: TurnPlayResult | null;
  lastEvent: MatchEvent | null;
  scores: Record<string, number>;
  hitsByUid: Record<string, number>;
  winnerUid: string | null;
  rematchCount: number;
  updatedAt: string;
}

const TURN_TIMEOUT_MS = 35000;

export const StopInTime: React.FC<GameModuleProps> = ({
  room,
  members,
  currentUser,
  isHost,
  onFinishMatch,
  onExitGame,
}) => {
  const isGuestMode = currentUser.uid.startsWith('guest_');
  const timerMode: TimerMode = room.timerMode || 'hidden';
  const toleranceSeconds = room.toleranceSeconds ?? 0.05;

  const [match, setMatch] = useState<StopInTimeMatchState | null>(null);
  const [localRunning, setLocalRunning] = useState(false);
  const [localElapsedMs, setLocalElapsedMs] = useState(0);
  const [localStoppedPreview, setLocalStoppedPreview] = useState<TurnPlayResult | null>(null);
  const [turnSecondsLeft, setTurnSecondsLeft] = useState<number>(35);
  const [isSubmittingStop, setIsSubmittingStop] = useState(false);
  const [matchPointsRecorded, setMatchPointsRecorded] = useState<string | null>(null);

  const startPerfRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const activeTurnIdRef = useRef<string | null>(null);
  const botTimeoutRef = useRef<number | null>(null);

  const buildInitialMatchState = useCallback(
    (rematchNumber = 0): StopInTimeMatchState => {
      const playerOrder = members.map((m) => m.userId);
      const initialScores: Record<string, number> = {};
      const initialHits: Record<string, number> = {};
      playerOrder.forEach((uid) => {
        initialScores[uid] = 0;
        initialHits[uid] = 0;
      });

      return {
        matchId: `${room.id}_${Date.now()}`,
        gameId: 'stop-in-time',
        phase: 'waiting_turn',
        roundNumber: 1,
        targetSeconds: generateRoundTargetSeconds(1),
        toleranceSeconds,
        timerMode,
        playerOrder,
        eliminatedUids: [],
        currentTurnIndex: 0,
        activePlayerUid: playerOrder[0] || currentUser.uid,
        turnDeadlineMs: Date.now() + TURN_TIMEOUT_MS,
        lastResult: null,
        lastEvent:
          rematchNumber > 0
            ? {
                id: `ev_${Date.now()}`,
                type: 'rematch',
                title: 'Revanche Iniciada!',
                message: 'Todos os jogadores voltaram para a arena. Boa sorte!',
              }
            : null,
        scores: initialScores,
        hitsByUid: initialHits,
        winnerUid: null,
        rematchCount: rematchNumber,
        updatedAt: new Date().toISOString(),
      };
    },
    [members, room.id, toleranceSeconds, timerMode, currentUser.uid]
  );

  const buildInitialRef = useRef(buildInitialMatchState);
  buildInitialRef.current = buildInitialMatchState;

  // Sync match state via Firestore or local Guest state
  useEffect(() => {
    if (isGuestMode) {
      setMatch((prev) => prev || buildInitialRef.current(0));
      return;
    }

    const matchRef = doc(db, 'rooms', room.id, 'matches', 'current');
    const unsub = onSnapshot(
      matchRef,
      async (snap) => {
        if (snap.exists()) {
          const data = snap.data() as StopInTimeMatchState;
          setMatch(data);
        } else if (isHost) {
          const init = buildInitialRef.current(0);
          try {
            await setDoc(matchRef, init);
          } catch (err) {
            console.error('Failed to initialize match doc:', err);
          }
        }
      },
      (err) => {
        console.error('Match listener error:', err);
      }
    );

    return () => unsub();
  }, [isGuestMode, room.id, isHost]);

  // Member presence heartbeat in real Firestore mode (every 8s)
  useEffect(() => {
    if (isGuestMode) return;

    const sendHeartbeat = () => {
      updateDoc(doc(db, 'rooms', room.id, 'members', currentUser.uid), {
        lastSeenAt: new Date().toISOString(),
      }).catch(() => {});
    };

    sendHeartbeat();
    const interval = window.setInterval(sendHeartbeat, 8000);
    return () => clearInterval(interval);
  }, [isGuestMode, room.id, currentUser.uid]);

  // Persist match state helper
  const updateMatchState = useCallback(
    async (updated: StopInTimeMatchState) => {
      if (isGuestMode) {
        setMatch(updated);
        return;
      }
      try {
        await setDoc(doc(db, 'rooms', room.id, 'matches', 'current'), updated);
      } catch (err) {
        console.error('Failed updating match state:', err);
      }
    },
    [isGuestMode, room.id]
  );

  // Award points & record match history once when match finishes
  useEffect(() => {
    if (!match || match.phase !== 'finished' || !match.winnerUid) return;
    if (matchPointsRecorded === match.matchId) return;

    setMatchPointsRecorded(match.matchId);

    const pointsByUid: Record<string, number> = {};
    const hitsByUid: Record<string, number> = {};
    match.playerOrder.forEach((uid) => {
      const won = uid === match.winnerUid;
      const hits = match.hitsByUid[uid] || 0;
      hitsByUid[uid] = hits;
      pointsByUid[uid] = calculateStopInTimePoints(won, hits, match.timerMode);
    });

    onFinishMatch({
      winnerUid: match.winnerUid,
      scores: match.scores,
      pointsByUid,
      hitsByUid,
    }).catch((err) => console.warn('onFinishMatch error:', err));
  }, [match, matchPointsRecorded, onFinishMatch]);

  // Turn timeout & disconnection handler
  const handleTimeoutEliminate = useCallback(
    async (timedOutUid: string) => {
      if (!match || match.phase === 'finished') return;
      if (match.eliminatedUids.includes(timedOutUid)) return;

      const timedOutMember = members.find((m) => m.userId === timedOutUid);
      const nextEliminated = [...match.eliminatedUids, timedOutUid];
      const winner = determineWinner(match.playerOrder, nextEliminated);

      const event: MatchEvent = {
        id: `ev_${Date.now()}`,
        type: 'timeout',
        title: 'Desconexão / Tempo Esgotado',
        message: `${timedOutMember?.displayName || 'Jogador'} não respondeu a tempo e foi eliminado!`,
        eliminatedUid: timedOutUid,
      };

      if (winner) {
        await updateMatchState({
          ...match,
          phase: 'finished',
          eliminatedUids: nextEliminated,
          winnerUid: winner,
          lastEvent: event,
          updatedAt: new Date().toISOString(),
        });
        return;
      }

      const nextIdx = getNextActivePlayerIndex(
        match.playerOrder,
        match.currentTurnIndex,
        nextEliminated
      );
      const wrapped = nextIdx <= match.currentTurnIndex;
      const nextRound = wrapped ? match.roundNumber + 1 : match.roundNumber;

      await updateMatchState({
        ...match,
        phase: 'waiting_turn',
        eliminatedUids: nextEliminated,
        currentTurnIndex: nextIdx,
        activePlayerUid: match.playerOrder[nextIdx],
        roundNumber: nextRound,
        targetSeconds: generateRoundTargetSeconds(nextRound),
        turnDeadlineMs: Date.now() + TURN_TIMEOUT_MS,
        lastEvent: event,
        updatedAt: new Date().toISOString(),
      });
    },
    [match, members, updateMatchState]
  );

  // Countdown tick & disconnect monitor
  useEffect(() => {
    if (!match || match.phase === 'finished') return;

    const timer = window.setInterval(() => {
      const remainingMs = Math.max(0, match.turnDeadlineMs - Date.now());
      setTurnSecondsLeft(Math.ceil(remainingMs / 1000));

      // Check if active player disconnected (stale heartbeat > 25s) or turn deadline expired
      const activeMember = members.find((m) => m.userId === match.activePlayerUid);
      const isBot = match.activePlayerUid.startsWith('simulated_');
      const lastSeenAgeMs =
        activeMember?.lastSeenAt && !isBot
          ? Date.now() - new Date(activeMember.lastSeenAt).getTime()
          : 0;

      const isDisconnected = !isGuestMode && !isBot && lastSeenAgeMs > 25000 && remainingMs < 20000;

      if ((remainingMs <= 0 || isDisconnected) && !localRunning) {
        // Only host (or first surviving non-active member if host is the dropped one) executes timeout elimination
        const coordinatorUid =
          !match.eliminatedUids.includes(room.hostId) && room.hostId !== match.activePlayerUid
            ? room.hostId
            : match.playerOrder.find(
                (uid) => uid !== match.activePlayerUid && !match.eliminatedUids.includes(uid)
              );

        if (currentUser.uid === coordinatorUid) {
          handleTimeoutEliminate(match.activePlayerUid);
        }
      }
    }, 500);

    return () => clearInterval(timer);
  }, [
    match,
    members,
    isGuestMode,
    localRunning,
    room.hostId,
    currentUser.uid,
    handleTimeoutEliminate,
  ]);

  // Cleanup animation frame on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (botTimeoutRef.current) clearTimeout(botTimeoutRef.current);
    };
  }, []);

  // Start Turn Timer
  const handleStartTimer = async () => {
    if (!match || match.phase !== 'waiting_turn') return;
    if (match.activePlayerUid !== currentUser.uid) return;
    if (localRunning) return;

    setLocalStoppedPreview(null);
    setLocalElapsedMs(0);
    setLocalRunning(true);
    startPerfRef.current = performance.now();

    const loop = () => {
      const elapsed = performance.now() - startPerfRef.current;
      setLocalElapsedMs(elapsed);
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);

    const turnId = `turn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    activeTurnIdRef.current = turnId;

    if (!isGuestMode) {
      try {
        await setDoc(doc(db, 'rooms', room.id, 'turns', turnId), {
          turnId,
          playerUid: currentUser.uid,
          status: 'running',
          startedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'rooms', room.id, 'matches', 'current'), {
          phase: 'running_turn',
          activeTurnId: turnId,
          turnDeadlineMs: Date.now() + TURN_TIMEOUT_MS,
          updatedAt: new Date().toISOString(),
        });
      } catch (err) {
        console.warn('Start turn sync warning:', err);
      }
    } else {
      setMatch((prev) =>
        prev
          ? {
              ...prev,
              phase: 'running_turn',
              activeTurnId: turnId,
              turnDeadlineMs: Date.now() + TURN_TIMEOUT_MS,
            }
          : prev
      );
    }
  };

  // Stop Turn Timer & Publish Result
  const handleStopTimer = async () => {
    if (!match || !localRunning || isSubmittingStop) return;
    setIsSubmittingStop(true);

    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const markedMs = Math.round(performance.now() - startPerfRef.current);
    setLocalElapsedMs(markedMs);
    setLocalRunning(false);

    const evalRes = evaluateStopResult(
      markedMs,
      match.targetSeconds,
      match.toleranceSeconds
    );

    let serverDurationMs: number | null = markedMs;
    let serverValid = true;
    let serverValidationReason: string | undefined;

    const turnId = activeTurnIdRef.current || match.activeTurnId;

    if (!isGuestMode && turnId) {
      try {
        const turnRef = doc(db, 'rooms', room.id, 'turns', turnId);
        await updateDoc(turnRef, {
          status: 'stopped',
          stoppedAt: serverTimestamp(),
          clientDurationMs: markedMs,
        });

        // Fetch server-committed timestamps for anti-cheat comparison
        const committedSnap = await getDocFromServer(turnRef);
        if (committedSnap.exists()) {
          const tData = committedSnap.data();
          const startTs = tData.startedAt as Timestamp | undefined;
          const stopTs = tData.stoppedAt as Timestamp | undefined;
          if (startTs && stopTs) {
            const validation = validateServerTiming(
              markedMs,
              startTs.toMillis(),
              stopTs.toMillis()
            );
            serverDurationMs = validation.serverDurationMs;
            serverValid = validation.valid;
            serverValidationReason = validation.reason;
          }
        }
      } catch (err) {
        console.warn('Server timing verification fallback:', err);
      }
    }

    const turnNumber = (match.lastResult?.turnNumber || 0) + 1;
    const playResult: TurnPlayResult = {
      turnNumber,
      roundNumber: match.roundNumber,
      playerUid: currentUser.uid,
      playerName: currentUser.displayName,
      targetSeconds: match.targetSeconds,
      toleranceSeconds: match.toleranceSeconds,
      markedMs: evalRes.markedMs,
      markedSeconds: evalRes.markedSeconds,
      diffSeconds: evalRes.diffSeconds,
      absDiffSeconds: evalRes.absDiffSeconds,
      isHit: evalRes.isHit,
      serverDurationMs,
      serverValid,
      serverValidationReason,
      createdAt: new Date().toISOString(),
    };

    setLocalStoppedPreview(playResult);

    const nextIdx = getNextActivePlayerIndex(
      match.playerOrder,
      match.currentTurnIndex,
      match.eliminatedUids
    );
    const wrapped = nextIdx <= match.currentTurnIndex;
    const nextRound = wrapped ? match.roundNumber + 1 : match.roundNumber;

    const updatedScores = { ...match.scores };
    const updatedHits = { ...match.hitsByUid };
    if (evalRes.isHit && serverValid && match.timerMode !== 'visible') {
      updatedScores[currentUser.uid] = (updatedScores[currentUser.uid] || 0) + 50;
      updatedHits[currentUser.uid] = (updatedHits[currentUser.uid] || 0) + 1;
    } else if (evalRes.isHit && serverValid) {
      updatedHits[currentUser.uid] = (updatedHits[currentUser.uid] || 0) + 1;
    }

    await updateMatchState({
      ...match,
      phase: 'waiting_turn',
      currentTurnIndex: nextIdx,
      activePlayerUid: match.playerOrder[nextIdx],
      roundNumber: nextRound,
      targetSeconds: generateRoundTargetSeconds(nextRound),
      turnDeadlineMs: Date.now() + TURN_TIMEOUT_MS,
      lastResult: playResult,
      lastEvent: {
        id: `ev_${Date.now()}`,
        type: 'play',
        title: `${currentUser.displayName} parou em ${evalRes.markedSeconds.toFixed(3)}s`,
        message: `Diferença de ${formatSignedDiff(evalRes.diffSeconds)}s em relação ao alvo (${match.targetSeconds.toFixed(2)}s).`,
      },
      scores: updatedScores,
      hitsByUid: updatedHits,
      updatedAt: new Date().toISOString(),
    });

    setIsSubmittingStop(false);
  };

  // Doubt ("Duvidar") previous player's turn
  const handleDoubt = async () => {
    if (!match || match.phase !== 'waiting_turn') return;
    if (match.activePlayerUid !== currentUser.uid) return;
    if (!match.lastResult) return;
    if (match.lastResult.playerUid === currentUser.uid) return;
    if (match.eliminatedUids.includes(match.lastResult.playerUid)) return;

    const resolution: DoubtResolution = resolveDoubt(match.lastResult, currentUser.uid);
    const nextEliminated = [...match.eliminatedUids, resolution.eliminatedUid];
    const winner = determineWinner(match.playerOrder, nextEliminated);

    const event: MatchEvent = {
      id: `ev_${Date.now()}`,
      type: resolution.doubtSuccess ? 'doubt_success' : 'doubt_fail',
      title: resolution.doubtSuccess
        ? 'Dúvida Confirmada! Rival Eliminado!'
        : 'Dúvida Falhou! Desafiante Eliminado!',
      message: resolution.reason,
      eliminatedUid: resolution.eliminatedUid,
    };

    if (winner) {
      await updateMatchState({
        ...match,
        phase: 'finished',
        eliminatedUids: nextEliminated,
        winnerUid: winner,
        lastResult: null,
        lastEvent: event,
        updatedAt: new Date().toISOString(),
      });
      return;
    }

    // Determine who acts next:
    // If challenger survived (doubtSuccess === true), challenger keeps the turn to start playing!
    // If challenger was eliminated (doubtSuccess === false), move to next alive player.
    let nextIdx = match.currentTurnIndex;
    if (resolution.eliminatedUid === currentUser.uid) {
      nextIdx = getNextActivePlayerIndex(
        match.playerOrder,
        match.currentTurnIndex,
        nextEliminated
      );
    }

    await updateMatchState({
      ...match,
      phase: 'waiting_turn',
      eliminatedUids: nextEliminated,
      currentTurnIndex: nextIdx,
      activePlayerUid: match.playerOrder[nextIdx],
      turnDeadlineMs: Date.now() + TURN_TIMEOUT_MS,
      lastResult: null,
      lastEvent: event,
      updatedAt: new Date().toISOString(),
    });
  };

  // Rematch in the same room
  const handleRematch = async () => {
    if (!match) return;
    setLocalStoppedPreview(null);
    setLocalElapsedMs(0);
    setLocalRunning(false);
    setMatchPointsRecorded(null);
    const fresh = buildInitialMatchState((match.rematchCount || 0) + 1);
    await updateMatchState(fresh);
  };

  // Guest / Bot Automated Turn Simulation
  useEffect(() => {
    if (!isGuestMode || !match || match.phase !== 'waiting_turn') return;
    if (!match.activePlayerUid.startsWith('simulated_')) return;

    botTimeoutRef.current = window.setTimeout(() => {
      const botMember = members.find((m) => m.userId === match.activePlayerUid);
      const botName = botMember?.displayName || 'Duelista Fantasma';

      // Check if Bot wants to doubt the player's last result
      if (
        match.lastResult &&
        match.lastResult.playerUid !== match.activePlayerUid &&
        !match.eliminatedUids.includes(match.lastResult.playerUid)
      ) {
        const playerMissed = !match.lastResult.isHit;
        const shouldBotDoubt = playerMissed ? Math.random() < 0.75 : Math.random() < 0.15;

        if (shouldBotDoubt) {
          const res = resolveDoubt(match.lastResult, match.activePlayerUid);
          const nextElim = [...match.eliminatedUids, res.eliminatedUid];
          const winner = determineWinner(match.playerOrder, nextElim);

          const ev: MatchEvent = {
            id: `ev_${Date.now()}`,
            type: res.doubtSuccess ? 'doubt_success' : 'doubt_fail',
            title: res.doubtSuccess
              ? `${botName} duvidou e acertou!`
              : `${botName} duvidou e se deu mal!`,
            message: res.reason,
            eliminatedUid: res.eliminatedUid,
          };

          if (winner) {
            setMatch({
              ...match,
              phase: 'finished',
              eliminatedUids: nextElim,
              winnerUid: winner,
              lastResult: null,
              lastEvent: ev,
              updatedAt: new Date().toISOString(),
            });
            return;
          }

          const nextIdx =
            res.eliminatedUid === match.activePlayerUid
              ? getNextActivePlayerIndex(match.playerOrder, match.currentTurnIndex, nextElim)
              : match.currentTurnIndex;

          setMatch({
            ...match,
            phase: 'waiting_turn',
            eliminatedUids: nextElim,
            currentTurnIndex: nextIdx,
            activePlayerUid: match.playerOrder[nextIdx],
            turnDeadlineMs: Date.now() + TURN_TIMEOUT_MS,
            lastResult: null,
            lastEvent: ev,
            updatedAt: new Date().toISOString(),
          });
          return;
        }
      }

      // Otherwise Bot takes its stop-in-time turn
      const willHit = Math.random() < 0.45;
      const offsetMs = willHit
        ? Math.round((Math.random() * 2 - 1) * (match.toleranceSeconds * 700))
        : Math.round((Math.random() < 0.5 ? 1 : -1) * (120 + Math.random() * 190));

      const botMarkedMs = Math.max(250, Math.round(match.targetSeconds * 1000) + offsetMs);
      const evalRes = evaluateStopResult(
        botMarkedMs,
        match.targetSeconds,
        match.toleranceSeconds
      );

      const botPlay: TurnPlayResult = {
        turnNumber: (match.lastResult?.turnNumber || 0) + 1,
        roundNumber: match.roundNumber,
        playerUid: match.activePlayerUid,
        playerName: botName,
        targetSeconds: match.targetSeconds,
        toleranceSeconds: match.toleranceSeconds,
        markedMs: evalRes.markedMs,
        markedSeconds: evalRes.markedSeconds,
        diffSeconds: evalRes.diffSeconds,
        absDiffSeconds: evalRes.absDiffSeconds,
        isHit: evalRes.isHit,
        serverDurationMs: botMarkedMs,
        serverValid: true,
        createdAt: new Date().toISOString(),
      };

      const nextIdx = getNextActivePlayerIndex(
        match.playerOrder,
        match.currentTurnIndex,
        match.eliminatedUids
      );
      const wrapped = nextIdx <= match.currentTurnIndex;
      const nextRound = wrapped ? match.roundNumber + 1 : match.roundNumber;

      const updatedScores = { ...match.scores };
      const updatedHits = { ...match.hitsByUid };
      if (evalRes.isHit && match.timerMode !== 'visible') {
        updatedScores[match.activePlayerUid] =
          (updatedScores[match.activePlayerUid] || 0) + 50;
        updatedHits[match.activePlayerUid] = (updatedHits[match.activePlayerUid] || 0) + 1;
      } else if (evalRes.isHit) {
        updatedHits[match.activePlayerUid] = (updatedHits[match.activePlayerUid] || 0) + 1;
      }

      setMatch({
        ...match,
        phase: 'waiting_turn',
        currentTurnIndex: nextIdx,
        activePlayerUid: match.playerOrder[nextIdx],
        roundNumber: nextRound,
        targetSeconds: generateRoundTargetSeconds(nextRound),
        turnDeadlineMs: Date.now() + TURN_TIMEOUT_MS,
        lastResult: botPlay,
        lastEvent: {
          id: `ev_${Date.now()}`,
          type: 'play',
          title: `${botName} parou em ${evalRes.markedSeconds.toFixed(3)}s`,
          message: `Diferença de ${formatSignedDiff(evalRes.diffSeconds)}s para o alvo (${match.targetSeconds.toFixed(2)}s).`,
        },
        scores: updatedScores,
        hitsByUid: updatedHits,
        updatedAt: new Date().toISOString(),
      });
    }, 1400);

    return () => {
      if (botTimeoutRef.current) clearTimeout(botTimeoutRef.current);
    };
  }, [isGuestMode, match, members]);

  // Keyboard Space shortcut for Start / Stop
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      e.preventDefault();

      if (localRunning) {
        handleStopTimer();
      } else if (
        match &&
        match.phase === 'waiting_turn' &&
        match.activePlayerUid === currentUser.uid
      ) {
        handleStartTimer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!match) {
    return (
      <div className="w-full max-w-4xl mx-auto py-20 text-center space-y-3">
        <div className="w-9 h-9 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs text-zinc-400">Sincronizando arena Pare no Tempo...</p>
      </div>
    );
  }

  const isMyTurn = match.activePlayerUid === currentUser.uid && match.phase !== 'finished';
  const amIEliminated = match.eliminatedUids.includes(currentUser.uid);
  const activePlayerMember = members.find((m) => m.userId === match.activePlayerUid);
  const modeInfo = TIMER_MODE_CONFIG[match.timerMode || 'hidden'];
  const showNumericTimer = shouldShowTimerDisplay(
    match.timerMode || 'hidden',
    localElapsedMs,
    !localRunning
  );

  const canDoubtPrevious =
    isMyTurn &&
    match.phase === 'waiting_turn' &&
    !localRunning &&
    match.lastResult !== null &&
    match.lastResult.playerUid !== currentUser.uid &&
    !match.eliminatedUids.includes(match.lastResult.playerUid);

  const winnerMember = match.winnerUid
    ? members.find((m) => m.userId === match.winnerUid)
    : null;

  return (
    <div className="w-full max-w-5xl mx-auto space-y-5 animate-in fade-in duration-300">
      {/* Top Match Header Bar */}
      <div className="bg-zinc-900/90 border border-zinc-800 rounded-3xl p-4 sm:p-5 shadow-xl backdrop-blur-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
            <Timer className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-black tracking-tight text-zinc-100">
                Pare no Tempo
              </h1>
              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold">
                Rodada {match.roundNumber}
              </span>
              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-zinc-800 border border-zinc-700 text-zinc-300 font-medium">
                {modeInfo.badge}
              </span>
              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-zinc-800 border border-zinc-700 text-zinc-300 font-mono">
                ±{match.toleranceSeconds.toFixed(2).replace('.', ',')}s
              </span>
            </div>
            <p className="text-xs text-zinc-400 mt-0.5">
              Sala <span className="font-mono text-zinc-300">{room.code}</span>
              {match.timerMode === 'visible' && (
                <span className="text-amber-400 ml-2 font-semibold">
                  • Modo Treino (sem pontos extras)
                </span>
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onExitGame}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-700 bg-zinc-800/80 hover:bg-zinc-700 text-xs font-semibold text-zinc-300 transition-colors self-start sm:self-center"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Sair para o Lobby
        </button>
      </div>

      {/* Victory Screen */}
      {match.phase === 'finished' && match.winnerUid ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          className="bg-zinc-900/95 border border-emerald-500/30 rounded-3xl p-6 sm:p-10 shadow-2xl text-center space-y-6 relative overflow-hidden"
        >
          <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-96 h-96 bg-emerald-500/15 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 space-y-4">
            <motion.div
              initial={{ rotate: -10, scale: 0.8 }}
              animate={{ rotate: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 220, damping: 14 }}
              className="w-20 h-20 mx-auto rounded-full bg-amber-500/15 border-2 border-amber-400/50 flex items-center justify-center text-amber-400 shadow-lg shadow-amber-500/20"
            >
              <Trophy className="w-10 h-10" />
            </motion.div>

            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-bold uppercase tracking-widest">
                <Sparkles className="w-3.5 h-3.5" /> Vitória na Arena
              </span>
              <h2 className="text-3xl sm:text-4xl font-black text-zinc-100 mt-2">
                {winnerMember?.displayName || 'Campeão'} venceu!
              </h2>
              {match.lastEvent && (
                <p className="text-xs sm:text-sm text-zinc-400 max-w-lg mx-auto mt-1.5">
                  {match.lastEvent.message}
                </p>
              )}
            </div>

            {winnerMember && (
              <div className="flex justify-center py-2">
                <AvatarWithFrame
                  avatarUrl={winnerMember.avatarUrl}
                  displayName={winnerMember.displayName}
                  frame={winnerMember.avatarFrame}
                  level={winnerMember.level}
                  size="xl"
                  showBadge={true}
                />
              </div>
            )}

            {/* Player Summary & Points Awarded */}
            <div className="w-full max-w-lg mx-auto bg-zinc-950/70 border border-zinc-800 rounded-2xl p-4 space-y-2 text-left">
              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 px-1 pb-1 flex justify-between">
                <span>Classificação & Pontos</span>
                <span>{match.timerMode === 'visible' ? 'Modo Treino' : 'XP Ganho'}</span>
              </div>

              {match.playerOrder.map((uid) => {
                const m = members.find((item) => item.userId === uid);
                if (!m) return null;
                const isWinner = uid === match.winnerUid;
                const hits = match.hitsByUid[uid] || 0;
                const earned = calculateStopInTimePoints(isWinner, hits, match.timerMode);

                return (
                  <div
                    key={uid}
                    className={`flex items-center justify-between p-3 rounded-xl border ${
                      isWinner
                        ? 'bg-emerald-500/10 border-emerald-500/40'
                        : 'bg-zinc-900/70 border-zinc-800'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <AvatarWithFrame
                        avatarUrl={m.avatarUrl}
                        displayName={m.displayName}
                        frame={m.avatarFrame}
                        level={m.level}
                        size="sm"
                      />
                      <div>
                        <span className="text-sm font-bold text-zinc-100 block">
                          {m.displayName} {uid === currentUser.uid && '(Você)'}
                        </span>
                        <span className="text-[11px] text-zinc-400">
                          {isWinner ? '🏆 Sobrevivente Final' : '💀 Eliminado'} • {hits} acerto(s)
                        </span>
                      </div>
                    </div>

                    <span
                      className={`font-mono font-black text-sm ${
                        earned > 0 ? 'text-emerald-400' : 'text-zinc-500'
                      }`}
                    >
                      {earned > 0 ? `+${earned} XP` : '0 XP'}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {(isHost || isGuestMode) && (
                <button
                  type="button"
                  onClick={handleRematch}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-zinc-950 font-black text-sm shadow-lg shadow-emerald-500/20 active:scale-95 transition-all"
                >
                  <RefreshCw className="w-4 h-4" /> Jogar Revanche
                </button>
              )}

              <button
                type="button"
                onClick={onExitGame}
                className="px-5 py-3 rounded-2xl border border-zinc-700 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-sm transition-colors"
              >
                Voltar ao Lobby
              </button>
            </div>
          </div>
        </motion.div>
      ) : (
        /* Active Match View */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Main Interactive Chronometer Stage (Left/Center 8 cols) */}
          <div className="lg:col-span-8 space-y-5">
            {/* Target Banner + Turn Timer */}
            <div className="bg-zinc-900/90 border border-zinc-800 rounded-3xl p-5 sm:p-6 shadow-xl space-y-4">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                    <Target className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="text-[11px] uppercase font-bold tracking-widest text-zinc-400 block">
                      Tempo Alvo da Rodada
                    </span>
                    <span className="text-3xl sm:text-4xl font-black font-mono text-zinc-100">
                      {match.targetSeconds.toFixed(2)}s
                    </span>
                  </div>
                </div>

                {/* Turn Status Indicator */}
                <div className="text-center sm:text-right">
                  <span className="text-[11px] uppercase font-bold tracking-wider text-zinc-400 block">
                    Vez Atual
                  </span>
                  <div className="flex items-center justify-center sm:justify-end gap-2 mt-0.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                    <span className="text-sm font-bold text-emerald-400">
                      {isMyTurn ? 'SUA VEZ!' : activePlayerMember?.displayName || 'Jogador'}
                    </span>
                    <span className="text-xs font-mono px-2 py-0.5 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-300">
                      {turnSecondsLeft}s
                    </span>
                  </div>
                </div>
              </div>

              {/* Subtle Turn Timeout Bar */}
              <div className="w-full h-1.5 rounded-full bg-zinc-950 overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 rounded-full ${
                    turnSecondsLeft <= 8 ? 'bg-rose-500' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${Math.min(100, (turnSecondsLeft / 35) * 100)}%` }}
                />
              </div>
            </div>

            {/* Chronometer Interactive Box */}
            <div className="bg-zinc-900/90 border border-zinc-800 rounded-3xl p-6 sm:p-10 shadow-xl flex flex-col items-center justify-center text-center min-h-[340px] space-y-6 relative overflow-hidden">
              {/* Visual Display of Timer */}
              <div className="space-y-2">
                {localRunning ? (
                  showNumericTimer ? (
                    <div className="space-y-1">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-emerald-400">
                        <Eye className="w-3.5 h-3.5" />
                        {match.timerMode === 'hide_after_05s'
                          ? 'Contando (oculta em 0,5s)'
                          : 'Cronômetro Visível'}
                      </span>
                      <div
                        data-testid="timer-display"
                        className="text-5xl sm:text-7xl font-black font-mono text-zinc-100 tracking-tight tabular-nums"
                      >
                        {(localElapsedMs / 1000).toFixed(3)}s
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3 py-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-amber-400">
                        <EyeOff className="w-3.5 h-3.5" /> Cronômetro Oculto
                      </span>
                      <div
                        data-testid="timer-hidden-indicator"
                        className="flex items-center justify-center gap-3 h-16 sm:h-20"
                      >
                        <motion.span
                          animate={{ opacity: [0.25, 1, 0.25], scale: [0.9, 1.2, 0.9] }}
                          transition={{ repeat: Infinity, duration: 0.9, delay: 0 }}
                          className="w-4 h-4 rounded-full bg-emerald-400"
                        />
                        <motion.span
                          animate={{ opacity: [0.25, 1, 0.25], scale: [0.9, 1.2, 0.9] }}
                          transition={{ repeat: Infinity, duration: 0.9, delay: 0.2 }}
                          className="w-4 h-4 rounded-full bg-emerald-400"
                        />
                        <motion.span
                          animate={{ opacity: [0.25, 1, 0.25], scale: [0.9, 1.2, 0.9] }}
                          transition={{ repeat: Infinity, duration: 0.9, delay: 0.4 }}
                          className="w-4 h-4 rounded-full bg-emerald-400"
                        />
                      </div>
                      <p className="text-xs text-zinc-400">
                        Sinta o ritmo e pare em{' '}
                        <strong className="text-zinc-200 font-mono">
                          {match.targetSeconds.toFixed(2)}s
                        </strong>
                        !
                      </p>
                    </div>
                  )
                ) : localStoppedPreview &&
                  match.lastResult?.playerUid === currentUser.uid ? (
                  <motion.div
                    initial={{ scale: 0.92, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="space-y-2"
                  >
                    <span className="text-xs font-bold uppercase tracking-widest text-zinc-400">
                      Sua Marcação
                    </span>
                    <div className="text-5xl sm:text-6xl font-black font-mono text-emerald-400 tabular-nums">
                      {localStoppedPreview.markedSeconds.toFixed(3)}s
                    </div>
                    <p className="text-sm font-mono text-zinc-300">
                      Diferença:{' '}
                      <span
                        className={
                          localStoppedPreview.isHit
                            ? 'text-emerald-400 font-bold'
                            : 'text-amber-400 font-bold'
                        }
                      >
                        {formatSignedDiff(localStoppedPreview.diffSeconds)}s
                      </span>
                    </p>
                  </motion.div>
                ) : (
                  <div className="space-y-2">
                    <span className="text-xs font-bold uppercase tracking-widest text-zinc-500">
                      {amIEliminated
                        ? 'Você foi eliminado — Assistindo'
                        : isMyTurn
                        ? 'Pronto para Jogar'
                        : match.phase === 'running_turn'
                        ? `${activePlayerMember?.displayName || 'Oponente'} está contando...`
                        : `Aguardando ${activePlayerMember?.displayName || 'Oponente'}`}
                    </span>
                    <div className="text-5xl sm:text-6xl font-black font-mono text-zinc-600 tabular-nums">
                      {match.phase === 'running_turn' ? '...' : '0.000s'}
                    </div>
                  </div>
                )}
              </div>

              {/* Action Controls */}
              {!amIEliminated && isMyTurn && (
                <div className="w-full max-w-md space-y-3">
                  {localRunning ? (
                    <button
                      type="button"
                      onClick={handleStopTimer}
                      disabled={isSubmittingStop}
                      className="w-full py-4 px-6 rounded-2xl bg-rose-500 hover:bg-rose-400 text-zinc-950 font-black text-base shadow-xl shadow-rose-500/25 active:scale-95 transition-all flex items-center justify-center gap-2.5"
                    >
                      <Square className="w-5 h-5 fill-zinc-950" /> Parar Agora [ESPAÇO]
                    </button>
                  ) : (
                    <div className="flex flex-col sm:flex-row gap-3">
                      {canDoubtPrevious && (
                        <button
                          type="button"
                          onClick={handleDoubt}
                          className="flex-1 py-3.5 px-4 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 font-black text-xs sm:text-sm transition-all flex items-center justify-center gap-2 active:scale-95"
                        >
                          <AlertOctagon className="w-4 h-4 shrink-0" />
                          Duvidar de {match.lastResult?.playerName.split(' ')[0]}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={handleStartTimer}
                        className="flex-1 py-3.5 px-6 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-zinc-950 font-black text-sm shadow-xl shadow-emerald-500/20 active:scale-95 transition-all flex items-center justify-center gap-2"
                      >
                        <Play className="w-4 h-4 fill-zinc-950" /> Iniciar [ESPAÇO]
                      </button>
                    </div>
                  )}

                  {canDoubtPrevious && !localRunning && (
                    <p className="text-[11px] text-zinc-400">
                      Desconfia que{' '}
                      <strong className="text-zinc-200">{match.lastResult?.playerName}</strong>{' '}
                      ultrapassou a margem de ±{match.toleranceSeconds.toFixed(2)}s? Clique em{' '}
                      <strong className="text-amber-300">Duvidar</strong> antes de iniciar sua vez!
                    </p>
                  )}
                </div>
              )}

              {amIEliminated && (
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-semibold">
                  <Skull className="w-4 h-4" /> Você foi eliminado desta partida. Acompanhe o desfecho ao vivo!
                </div>
              )}
            </div>

            {/* Latest Event / Doubt Resolution Banner */}
            <AnimatePresence mode="wait">
              {match.lastEvent && (
                <motion.div
                  key={match.lastEvent.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className={`p-4 rounded-2xl border flex items-start gap-3 ${
                    match.lastEvent.type === 'doubt_success'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                      : match.lastEvent.type === 'doubt_fail' || match.lastEvent.type === 'timeout'
                      ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                      : 'bg-zinc-900/90 border-zinc-800 text-zinc-200'
                  }`}
                >
                  <div className="mt-0.5 shrink-0">
                    {match.lastEvent.type === 'doubt_success' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    ) : match.lastEvent.type === 'doubt_fail' ? (
                      <XCircle className="w-5 h-5 text-rose-400" />
                    ) : match.lastEvent.type === 'timeout' ? (
                      <WifiOff className="w-5 h-5 text-rose-400" />
                    ) : (
                      <Timer className="w-5 h-5 text-indigo-400" />
                    )}
                  </div>
                  <div>
                    <h4 className="text-xs sm:text-sm font-bold">{match.lastEvent.title}</h4>
                    <p className="text-xs opacity-85 mt-0.5">{match.lastEvent.message}</p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Right Sidebar: Previous Result Reveal + Players Order (4 cols) */}
          <div className="lg:col-span-4 space-y-5">
            {/* Previous Play Exact Result Reveal */}
            <div className="bg-zinc-900/90 border border-zinc-800 rounded-3xl p-5 shadow-xl space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Resultado da Última Jogada
              </h3>

              {match.lastResult ? (
                <div className="p-4 rounded-2xl bg-zinc-950/70 border border-zinc-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-zinc-100">
                      {match.lastResult.playerName}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        match.lastResult.serverValid
                          ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                          : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                      }`}
                    >
                      {match.lastResult.serverValid ? (
                        <>
                          <ShieldCheck className="w-3 h-3" /> Servidor OK
                        </>
                      ) : (
                        <>
                          <ShieldAlert className="w-3 h-3" /> Suspeito
                        </>
                      )}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-center">
                    <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800">
                      <span className="text-[10px] uppercase text-zinc-500 block">Marcou</span>
                      <span className="text-lg font-black font-mono text-zinc-100">
                        {match.lastResult.markedSeconds.toFixed(3)}s
                      </span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-zinc-900 border border-zinc-800">
                      <span className="text-[10px] uppercase text-zinc-500 block">Diferença</span>
                      <span className="text-lg font-black font-mono text-amber-300">
                        {formatSignedDiff(match.lastResult.diffSeconds)}s
                      </span>
                    </div>
                  </div>

                  <p className="text-[11px] text-zinc-400 text-center">
                    Alvo: {match.lastResult.targetSeconds.toFixed(2)}s • Margem: ±
                    {match.lastResult.toleranceSeconds.toFixed(2)}s
                  </p>
                </div>
              ) : (
                <div className="p-6 rounded-2xl bg-zinc-950/40 border border-dashed border-zinc-800 text-center text-xs text-zinc-500">
                  Aguardando a próxima jogada ser concluída...
                </div>
              )}
            </div>

            {/* Players Turn Order & Survival Status */}
            <div className="bg-zinc-900/90 border border-zinc-800 rounded-3xl p-5 shadow-xl space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Ordem & Sobreviventes ({match.playerOrder.length - match.eliminatedUids.length}/
                {match.playerOrder.length})
              </h3>

              <div className="space-y-2">
                {match.playerOrder.map((uid) => {
                  const m = members.find((item) => item.userId === uid);
                  if (!m) return null;
                  const eliminated = match.eliminatedUids.includes(uid);
                  const active = match.activePlayerUid === uid && !eliminated;

                  return (
                    <div
                      key={uid}
                      className={`p-3 rounded-2xl border flex items-center justify-between transition-all ${
                        eliminated
                          ? 'bg-zinc-950/30 border-zinc-800/50 opacity-50'
                          : active
                          ? 'bg-emerald-500/10 border-emerald-500/40'
                          : 'bg-zinc-950/60 border-zinc-800'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AvatarWithFrame
                          avatarUrl={m.avatarUrl}
                          displayName={m.displayName}
                          frame={m.avatarFrame}
                          level={m.level}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-zinc-100 block truncate">
                            {m.displayName} {uid === currentUser.uid && '(Você)'}
                          </span>
                          <span className="text-[10px] font-mono text-zinc-400">
                            {match.hitsByUid[uid] || 0} acerto(s)
                          </span>
                        </div>
                      </div>

                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                          eliminated
                            ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                            : active
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {eliminated ? 'Eliminado' : active ? 'Na Vez' : 'Vivo'}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
