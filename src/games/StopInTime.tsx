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
  getDoc,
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
import { buildInitialStopInTimeMatch } from '../utils/roomHelpers';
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
  CheckCircle2,
  XCircle,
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
  const [matchLoadError, setMatchLoadError] = useState<string | null>(null);
  const [loadingTimedOut, setLoadingTimedOut] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [isReloading, setIsReloading] = useState(false);

  const startPerfRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const activeTurnIdRef = useRef<string | null>(null);
  const botTimeoutRef = useRef<number | null>(null);

  const buildInitialMatchState = useCallback(
    (rematchNumber = 0): StopInTimeMatchState =>
      buildInitialStopInTimeMatch(room, members, currentUser.uid, rematchNumber),
    [members, room, currentUser.uid]
  );

  const buildInitialRef = useRef(buildInitialMatchState);
  buildInitialRef.current = buildInitialMatchState;

  const ensureHostMatchDoc = useCallback(async () => {
    if (isGuestMode || !isHost) return;
    setMatchLoadError(null);
    const matchRef = doc(db, 'rooms', room.id, 'matches', 'current');
    const init = buildInitialRef.current(0);
    try {
      await setDoc(matchRef, init);
      setMatch(init);
      setLoadingTimedOut(false);
    } catch (err) {
      console.error('Failed to initialize match doc:', err);
      setMatchLoadError('Não foi possível criar os dados da partida no servidor.');
    }
  }, [isGuestMode, isHost, room.id]);

  const fetchMatchOnce = useCallback(async (): Promise<boolean> => {
    if (isGuestMode) return false;
    const matchRef = doc(db, 'rooms', room.id, 'matches', 'current');
    try {
      let snap;
      try {
        snap = await getDocFromServer(matchRef);
      } catch {
        snap = await getDoc(matchRef);
      }
      if (snap.exists()) {
        setLoadingTimedOut(false);
        setMatchLoadError(null);
        setMatch(snap.data() as StopInTimeMatchState);
        return true;
      }
    } catch (err) {
      console.warn('Direct match fetch warning:', err);
    }
    return false;
  }, [isGuestMode, room.id]);

  const handleManualReload = async () => {
    setIsReloading(true);
    setMatchLoadError(null);
    const found = await fetchMatchOnce();
    if (!found) {
      setReloadNonce((n) => n + 1);
    }
    setIsReloading(false);
  };

  useEffect(() => {
    if (isGuestMode) {
      setMatch((prev) => prev || buildInitialRef.current(0));
      return;
    }

    let cancelled = false;
    let resolved = false;
    setMatchLoadError(null);
    setLoadingTimedOut(false);
    const timeoutId = window.setTimeout(() => {
      if (!cancelled && !resolved) {
        setLoadingTimedOut(true);
      }
    }, 4500);

    const matchRef = doc(db, 'rooms', room.id, 'matches', 'current');
    const unsub = onSnapshot(
      matchRef,
      async (snap) => {
        if (cancelled) return;
        if (snap.exists()) {
          resolved = true;
          window.clearTimeout(timeoutId);
          setLoadingTimedOut(false);
          setMatchLoadError(null);
          setMatch(snap.data() as StopInTimeMatchState);
        } else if (isHost) {
          await ensureHostMatchDoc();
        }
      },
      (err) => {
        if (cancelled) return;
        console.error('Match listener error:', err);
        window.clearTimeout(timeoutId);
        setMatchLoadError(
          'Permissão negada ou falha de sincronização ao carregar a partida. Tente recarregar ou volte ao lobby.'
        );
      }
    );

    // Direct one-time fetch + brief retry in case snapshot propagation lags for non-host clients
    let retryCount = 0;
    const tryDirectFetch = async () => {
      if (cancelled || resolved) return;
      const found = await fetchMatchOnce();
      if (found) {
        resolved = true;
        window.clearTimeout(timeoutId);
      }
    };
    void tryDirectFetch();

    const retryInterval = window.setInterval(() => {
      retryCount += 1;
      if (cancelled || resolved || retryCount > 3) {
        window.clearInterval(retryInterval);
        return;
      }
      void tryDirectFetch();
    }, 1500);

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      window.clearInterval(retryInterval);
      unsub();
    };
  }, [isGuestMode, room.id, isHost, ensureHostMatchDoc, fetchMatchOnce, reloadNonce]);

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
        title: 'Desconexão ou tempo esgotado',
        message: `${timedOutMember?.displayName || 'Jogador'} não respondeu a tempo e foi eliminado.`,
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

  useEffect(() => {
    if (!match || match.phase === 'finished') return;

    const timer = window.setInterval(() => {
      const remainingMs = Math.max(0, match.turnDeadlineMs - Date.now());
      setTurnSecondsLeft(Math.ceil(remainingMs / 1000));

      const activeMember = members.find((m) => m.userId === match.activePlayerUid);
      const isBot = match.activePlayerUid.startsWith('simulated_');
      const lastSeenAgeMs =
        activeMember?.lastSeenAt && !isBot
          ? Date.now() - new Date(activeMember.lastSeenAt).getTime()
          : 0;

      const isDisconnected = !isGuestMode && !isBot && lastSeenAgeMs > 25000 && remainingMs < 20000;

      if ((remainingMs <= 0 || isDisconnected) && !localRunning) {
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

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (botTimeoutRef.current) clearTimeout(botTimeoutRef.current);
    };
  }, []);

  const handleStartTimer = async () => {
    if (!match || match.phase !== 'waiting_turn') return;
    if (match.activePlayerUid !== currentUser.uid) return;
    if (localRunning) return;

    setLocalStoppedPreview(null);
    setLocalElapsedMs(0);
    setLocalRunning(true);
    startPerfRef.current = performance.now();

    const loop = () => {
      setLocalElapsedMs(performance.now() - startPerfRef.current);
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
      ...(serverValidationReason ? { serverValidationReason } : {}),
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
        message: `Diferença de ${formatSignedDiff(evalRes.diffSeconds)}s para o alvo (${match.targetSeconds.toFixed(2)}s).`,
      },
      scores: updatedScores,
      hitsByUid: updatedHits,
      updatedAt: new Date().toISOString(),
    });

    setIsSubmittingStop(false);
  };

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
        ? 'Dúvida confirmada — rival eliminado'
        : 'Dúvida falhou — desafiante eliminado',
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

  const handleRematch = async () => {
    if (!match) return;
    setLocalStoppedPreview(null);
    setLocalElapsedMs(0);
    setLocalRunning(false);
    setMatchPointsRecorded(null);
    const fresh = buildInitialMatchState((match.rematchCount || 0) + 1);
    await updateMatchState(fresh);
  };

  useEffect(() => {
    if (!isGuestMode || !match || match.phase !== 'waiting_turn') return;
    if (!match.activePlayerUid.startsWith('simulated_')) return;

    botTimeoutRef.current = window.setTimeout(() => {
      const botMember = members.find((m) => m.userId === match.activePlayerUid);
      const botName = botMember?.displayName || 'Duelista Fantasma';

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
              ? `${botName} duvidou e acertou`
              : `${botName} duvidou e errou`,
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
      <div className="py-16 max-w-md mx-auto text-center space-y-4">
        {matchLoadError || loadingTimedOut ? (
          <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-6 space-y-4">
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              {matchLoadError || 'A partida está demorando mais que o esperado para sincronizar.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handleManualReload}
                disabled={isReloading}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isReloading ? 'animate-spin' : ''}`} />
                {isReloading ? 'Recarregando...' : 'Recarregar partida'}
              </button>
              {isHost && (
                <button
                  type="button"
                  onClick={ensureHostMatchDoc}
                  className="px-4 py-2 rounded-xl border border-indigo-500/40 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-xs font-semibold cursor-pointer"
                >
                  Recriar partida
                </button>
              )}
              <button
                type="button"
                onClick={onExitGame}
                className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                {isHost ? 'Voltar ao lobby' : 'Sair da partida'}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="w-7 h-7 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-sm text-zinc-500">Carregando partida...</p>
          </>
        )}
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
    <div className="w-full space-y-6">
      {/* Match Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-zinc-200 dark:border-zinc-800/80">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Pare no Tempo
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <span className="font-medium text-indigo-600 dark:text-indigo-400">
              Rodada {match.roundNumber}
            </span>
            <span aria-hidden="true">·</span>
            <span>{modeInfo.label}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">±{match.toleranceSeconds.toFixed(2).replace('.', ',')}s</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">Sala {room.code}</span>
            {match.timerMode === 'visible' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-600 dark:text-amber-400 font-medium">Modo treino</span>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onExitGame}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] hover:bg-zinc-50 dark:hover:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-300 transition-colors self-start sm:self-center cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> {isHost ? 'Voltar ao lobby' : 'Sair da partida'}
        </button>
      </div>

      {/* Victory Screen */}
      {match.phase === 'finished' && match.winnerUid ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.98, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-6 sm:p-10 text-center space-y-6"
        >
          <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 flex items-center justify-center text-amber-500">
            <Trophy className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              Fim de partida
            </p>
            <h2 className="text-3xl font-bold text-zinc-900 dark:text-zinc-50 tracking-tight">
              {winnerMember?.displayName || 'Campeão'} venceu!
            </h2>
            {match.lastEvent && (
              <p className="text-sm text-zinc-600 dark:text-zinc-400 max-w-lg mx-auto">
                {match.lastEvent.message}
              </p>
            )}
          </div>

          {winnerMember && (
            <div className="flex justify-center">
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

          {/* Classification Table */}
          <div className="w-full max-w-lg mx-auto rounded-xl border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800 text-left">
            <div className="px-4 py-2.5 text-xs font-medium text-zinc-500 flex justify-between bg-zinc-50 dark:bg-zinc-900/50 rounded-t-xl">
              <span>Classificação</span>
              <span>{match.timerMode === 'visible' ? 'Modo treino' : 'XP ganho'}</span>
            </div>

            {match.playerOrder.map((uid) => {
              const m = members.find((item) => item.userId === uid);
              const displayName = m?.displayName || (uid === currentUser.uid ? currentUser.displayName : 'Jogador');
              const isWinner = uid === match.winnerUid;
              const hits = match.hitsByUid[uid] || 0;
              const earned = calculateStopInTimePoints(isWinner, hits, match.timerMode);

              return (
                <div key={uid} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <AvatarWithFrame
                      avatarUrl={m?.avatarUrl || ''}
                      displayName={displayName}
                      frame={m?.avatarFrame || 'bronze'}
                      level={m?.level || 1}
                      size="sm"
                    />
                    <div>
                      <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 block">
                        {displayName} {uid === currentUser.uid && '(Você)'}
                      </span>
                      <span className="text-xs text-zinc-500">
                        {isWinner ? 'Vencedor' : 'Eliminado'} · {hits} acerto(s)
                      </span>
                    </div>
                  </div>

                  <span
                    className={`font-mono font-semibold text-sm tabular-nums ${
                      earned > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-zinc-400'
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
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm shadow-sm transition-colors cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" /> Jogar revanche
              </button>
            )}

            <button
              type="button"
              onClick={onExitGame}
              className="px-5 py-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 font-medium text-sm transition-colors cursor-pointer"
            >
              Voltar ao lobby
            </button>
          </div>
        </motion.div>
      ) : (
        /* Active Match View */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Main Interactive Chronometer Stage */}
          <div className="lg:col-span-8 space-y-4">
            {/* Target & Turn Info Card */}
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-5 sm:p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">
                    Tempo alvo da rodada
                  </span>
                  <span className="text-3xl sm:text-4xl font-bold font-mono text-zinc-900 dark:text-zinc-50 tabular-nums">
                    {match.targetSeconds.toFixed(2)}s
                  </span>
                </div>

                <div className="sm:text-right">
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">
                    Vez atual
                  </span>
                  <div className="flex items-center sm:justify-end gap-2 mt-0.5">
                    <span
                      className={`text-sm font-semibold ${
                        isMyTurn
                          ? 'text-indigo-600 dark:text-indigo-400'
                          : 'text-zinc-900 dark:text-zinc-100'
                      }`}
                    >
                      {isMyTurn ? 'Sua vez' : activePlayerMember?.displayName || 'Jogador'}
                    </span>
                    <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 tabular-nums">
                      {turnSecondsLeft}s
                    </span>
                  </div>
                </div>
              </div>

              <div className="w-full h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-900 overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 rounded-full ${
                    turnSecondsLeft <= 8 ? 'bg-rose-500' : 'bg-indigo-600 dark:bg-indigo-500'
                  }`}
                  style={{ width: `${Math.min(100, (turnSecondsLeft / 35) * 100)}%` }}
                />
              </div>
            </div>

            {/* Chronometer Instrument */}
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-6 sm:p-12 flex flex-col items-center justify-center text-center min-h-[340px] space-y-6">
              <div>
                {localRunning ? (
                  showNumericTimer ? (
                    <div className="space-y-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400">
                        <Eye className="w-3.5 h-3.5" />
                        {match.timerMode === 'hide_after_05s'
                          ? 'Oculta após 0,5s'
                          : 'Cronômetro visível'}
                      </span>
                      <div
                        data-testid="timer-display"
                        className="text-6xl sm:text-7xl font-bold font-mono text-zinc-900 dark:text-zinc-50 tracking-tight tabular-nums"
                      >
                        {(localElapsedMs / 1000).toFixed(3)}s
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3 py-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-400">
                        <EyeOff className="w-3.5 h-3.5" /> Cronômetro oculto
                      </span>
                      <div
                        data-testid="timer-hidden-indicator"
                        className="flex items-center justify-center gap-3 h-16 sm:h-20"
                      >
                        <motion.span
                          animate={{ opacity: [0.25, 1, 0.25], scale: [0.9, 1.15, 0.9] }}
                          transition={{ repeat: Infinity, duration: 0.9, delay: 0 }}
                          className="w-3.5 h-3.5 rounded-full bg-indigo-500"
                        />
                        <motion.span
                          animate={{ opacity: [0.25, 1, 0.25], scale: [0.9, 1.15, 0.9] }}
                          transition={{ repeat: Infinity, duration: 0.9, delay: 0.2 }}
                          className="w-3.5 h-3.5 rounded-full bg-indigo-500"
                        />
                        <motion.span
                          animate={{ opacity: [0.25, 1, 0.25], scale: [0.9, 1.15, 0.9] }}
                          transition={{ repeat: Infinity, duration: 0.9, delay: 0.4 }}
                          className="w-3.5 h-3.5 rounded-full bg-indigo-500"
                        />
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Pare o mais próximo possível de{' '}
                        <strong className="font-mono text-zinc-900 dark:text-zinc-100">
                          {match.targetSeconds.toFixed(2)}s
                        </strong>
                      </p>
                    </div>
                  )
                ) : localStoppedPreview && match.lastResult?.playerUid === currentUser.uid ? (
                  <motion.div
                    initial={{ scale: 0.96, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="space-y-2"
                  >
                    <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      Sua marcação
                    </span>
                    <div className="text-5xl sm:text-6xl font-bold font-mono text-zinc-900 dark:text-zinc-50 tabular-nums">
                      {localStoppedPreview.markedSeconds.toFixed(3)}s
                    </div>
                    <p className="text-sm font-mono text-zinc-500 dark:text-zinc-400">
                      Diferença:{' '}
                      <span
                        className={
                          localStoppedPreview.isHit
                            ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                            : 'text-amber-600 dark:text-amber-400 font-semibold'
                        }
                      >
                        {formatSignedDiff(localStoppedPreview.diffSeconds)}s
                      </span>
                    </p>
                  </motion.div>
                ) : (
                  <div className="space-y-2">
                    <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      {amIEliminated
                        ? 'Você foi eliminado — assistindo'
                        : isMyTurn
                        ? 'Pronto para jogar'
                        : match.phase === 'running_turn'
                        ? `${activePlayerMember?.displayName || 'Oponente'} está contando...`
                        : `Aguardando ${activePlayerMember?.displayName || 'Oponente'}`}
                    </span>
                    <div className="text-5xl sm:text-6xl font-bold font-mono text-zinc-300 dark:text-zinc-700 tabular-nums">
                      {match.phase === 'running_turn' ? '...' : '0.000s'}
                    </div>
                  </div>
                )}
              </div>

              {!amIEliminated && isMyTurn && (
                <div className="w-full max-w-md space-y-3">
                  {localRunning ? (
                    <button
                      type="button"
                      onClick={handleStopTimer}
                      disabled={isSubmittingStop}
                      className="w-full py-3.5 px-6 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-base shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Square className="w-4 h-4 fill-white" /> Parar agora [Espaço]
                    </button>
                  ) : (
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      {canDoubtPrevious && (
                        <button
                          type="button"
                          onClick={handleDoubt}
                          className="flex-1 py-3 px-4 rounded-xl border border-amber-500/40 bg-amber-50/70 dark:bg-amber-500/10 hover:bg-amber-100/70 dark:hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 font-semibold text-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <AlertOctagon className="w-4 h-4 shrink-0" />
                          Duvidar de {match.lastResult?.playerName.split(' ')[0]}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={handleStartTimer}
                        className="flex-1 py-3 px-6 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-white" /> Iniciar [Espaço]
                      </button>
                    </div>
                  )}

                  {canDoubtPrevious && !localRunning && (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Desconfia que{' '}
                      <strong className="text-zinc-800 dark:text-zinc-200">
                        {match.lastResult?.playerName}
                      </strong>{' '}
                      saiu da margem de ±{match.toleranceSeconds.toFixed(2)}s? Clique em{' '}
                      <strong className="text-amber-600 dark:text-amber-400">Duvidar</strong> antes
                      de iniciar sua vez.
                    </p>
                  )}
                </div>
              )}

              {amIEliminated && (
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-medium">
                  <Skull className="w-4 h-4" /> Você foi eliminado desta partida.
                </div>
              )}
            </div>

            {/* Event Banner */}
            <AnimatePresence mode="wait">
              {match.lastEvent && (
                <motion.div
                  key={match.lastEvent.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className={`p-4 rounded-xl border flex items-start gap-3 ${
                    match.lastEvent.type === 'doubt_success'
                      ? 'bg-emerald-50/70 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
                      : match.lastEvent.type === 'doubt_fail' || match.lastEvent.type === 'timeout'
                      ? 'bg-rose-50/70 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30 text-rose-900 dark:text-rose-200'
                      : 'bg-white dark:bg-[#111114] border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-200'
                  }`}
                >
                  <div className="mt-0.5 shrink-0">
                    {match.lastEvent.type === 'doubt_success' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    ) : match.lastEvent.type === 'doubt_fail' ? (
                      <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                    ) : match.lastEvent.type === 'timeout' ? (
                      <WifiOff className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                    ) : (
                      <Timer className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    )}
                  </div>
                  <div>
                    <h4 className="text-xs sm:text-sm font-semibold">{match.lastEvent.title}</h4>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                      {match.lastEvent.message}
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Right Sidebar: Previous Play & Survivors */}
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-5 space-y-3">
              <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Resultado da última jogada
              </h3>

              {match.lastResult ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {match.lastResult.playerName}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-medium ${
                        match.lastResult.serverValid
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {match.lastResult.serverValid ? (
                        <>
                          <ShieldCheck className="w-3.5 h-3.5" /> Validado
                        </>
                      ) : (
                        <>
                          <ShieldAlert className="w-3.5 h-3.5" /> Suspeito
                        </>
                      )}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
                      <span className="text-[11px] text-zinc-500 block">Marcou</span>
                      <span className="text-lg font-mono font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                        {match.lastResult.markedSeconds.toFixed(3)}s
                      </span>
                    </div>
                    <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
                      <span className="text-[11px] text-zinc-500 block">Diferença</span>
                      <span className="text-lg font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                        {formatSignedDiff(match.lastResult.diffSeconds)}s
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-zinc-500">
                    Alvo: {match.lastResult.targetSeconds.toFixed(2)}s · Margem: ±
                    {match.lastResult.toleranceSeconds.toFixed(2)}s
                  </p>
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 text-center text-xs text-zinc-500">
                  Aguardando a próxima jogada...
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-5 space-y-3">
              <h3 className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 tabular-nums">
                Sobreviventes ({match.playerOrder.length - match.eliminatedUids.length}/
                {match.playerOrder.length})
              </h3>

              <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {match.playerOrder.map((uid) => {
                  const m = members.find((item) => item.userId === uid);
                  const displayName = m?.displayName || (uid === currentUser.uid ? currentUser.displayName : 'Jogador');
                  const avatarUrl = m?.avatarUrl || '';
                  const avatarFrame = m?.avatarFrame || 'bronze';
                  const level = m?.level || 1;
                  const eliminated = match.eliminatedUids.includes(uid);
                  const active = match.activePlayerUid === uid;
                  const hits = match.hitsByUid[uid] || 0;

                  return (
                    <div
                      key={uid}
                      className={`py-3 flex items-center justify-between gap-2 ${
                        eliminated ? 'opacity-45' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AvatarWithFrame
                          avatarUrl={avatarUrl}
                          displayName={displayName}
                          frame={avatarFrame}
                          level={level}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <span
                            className={`text-xs font-semibold block truncate ${
                              eliminated
                                ? 'line-through text-zinc-500'
                                : 'text-zinc-900 dark:text-zinc-100'
                            }`}
                          >
                            {displayName} {uid === currentUser.uid && '(Você)'}
                          </span>
                          <span className="text-[11px] font-mono text-zinc-500 tabular-nums">
                            {hits} acerto(s)
                          </span>
                        </div>
                      </div>

                      <span
                        className={`text-xs font-medium shrink-0 ${
                          eliminated
                            ? 'text-rose-600 dark:text-rose-400'
                            : active
                            ? 'text-indigo-600 dark:text-indigo-400 font-semibold'
                            : 'text-zinc-500'
                        }`}
                      >
                        {eliminated ? 'Eliminado' : active ? 'Na vez' : 'Vivo'}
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
