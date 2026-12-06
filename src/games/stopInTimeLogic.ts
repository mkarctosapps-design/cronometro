import { TimerMode } from '../types';

export interface StopEvaluation {
  markedMs: number;
  markedSeconds: number;
  targetSeconds: number;
  diffSeconds: number;
  absDiffSeconds: number;
  isHit: boolean;
}

export interface ServerTimingValidation {
  valid: boolean;
  serverDurationMs: number;
  driftMs: number;
  reason?: string;
}

export interface TurnPlayResult {
  turnNumber: number;
  roundNumber: number;
  playerUid: string;
  playerName: string;
  targetSeconds: number;
  toleranceSeconds: number;
  markedMs: number;
  markedSeconds: number;
  diffSeconds: number;
  absDiffSeconds: number;
  isHit: boolean;
  serverDurationMs: number | null;
  serverValid: boolean;
  serverValidationReason?: string;
  challengedByUid?: string;
  createdAt: string;
}

export interface DoubtResolution {
  doubtSuccess: boolean;
  eliminatedUid: string;
  survivorUid: string;
  previousPlayerUid: string;
  challengerUid: string;
  reason: string;
}

export const TIMER_MODE_CONFIG: Record<
  TimerMode,
  { label: string; shortDesc: string; badge: string }
> = {
  hidden: {
    label: 'Oculto',
    shortDesc: 'Cronômetro nunca aparece durante a jogada (apenas "..."). Revela só ao parar.',
    badge: '🙈 Oculto',
  },
  hide_after_05s: {
    label: 'Oculto após 0,5s',
    shortDesc: 'Mostra a contagem nos primeiros 0,5s e depois oculta até parar.',
    badge: '⏱️ Oculto 0,5s',
  },
  visible: {
    label: 'Visível (Treino)',
    shortDesc: 'Cronômetro visível o tempo todo. Modo treino sem pontos extras.',
    badge: '👁️ Treino',
  },
};

export const TOLERANCE_OPTIONS = [0.02, 0.05, 0.1, 0.15, 0.25];

const TARGET_PRESETS = [2.0, 2.5, 1.75, 3.0, 2.25, 3.5, 1.5, 2.75];

/**
 * Generates the round's target duration in seconds (always 2 decimals).
 * Round 1 defaults to 2.00s.
 */
export function generateRoundTargetSeconds(roundNumber: number): number {
  const safeRound = Math.max(1, Math.floor(roundNumber));
  const index = (safeRound - 1) % TARGET_PRESETS.length;
  return TARGET_PRESETS[index];
}

/**
 * Determines whether the numeric timer digits should be visible to the active player.
 */
export function shouldShowTimerDisplay(
  timerMode: TimerMode,
  elapsedMs: number,
  isStopped: boolean
): boolean {
  if (isStopped) return true;
  if (timerMode === 'visible') return true;
  if (timerMode === 'hidden') return false;
  return elapsedMs < 500;
}

/**
 * Evaluates a player's stop timestamp against the round target and configurable tolerance.
 */
export function evaluateStopResult(
  markedMs: number,
  targetSeconds: number,
  toleranceSeconds: number
): StopEvaluation {
  const safeMs = Math.max(0, Math.round(markedMs));
  const markedSeconds = Number((safeMs / 1000).toFixed(3));
  const diffSeconds = Number((markedSeconds - targetSeconds).toFixed(3));
  const absDiffSeconds = Number(Math.abs(diffSeconds).toFixed(3));
  // Small epsilon avoids binary floating point edge rejections on exact boundary (e.g. 2.050 - 2.000)
  const isHit = absDiffSeconds <= toleranceSeconds + 0.0005;

  return {
    markedMs: safeMs,
    markedSeconds,
    targetSeconds,
    diffSeconds,
    absDiffSeconds,
    isHit,
  };
}

/**
 * Validates client performance.now() duration against Firestore serverTimestamp() delta.
 */
export function validateServerTiming(
  clientDurationMs: number,
  serverStartedAtMs: number | null,
  serverStoppedAtMs: number | null,
  maxDriftMs = 2500
): ServerTimingValidation {
  if (clientDurationMs < 0 || clientDurationMs > 60000) {
    return {
      valid: false,
      serverDurationMs: 0,
      driftMs: clientDurationMs,
      reason: 'Tempo fora dos limites permitidos.',
    };
  }

  if (serverStartedAtMs === null || serverStoppedAtMs === null) {
    return {
      valid: true,
      serverDurationMs: clientDurationMs,
      driftMs: 0,
    };
  }

  const serverDurationMs = Math.round(serverStoppedAtMs - serverStartedAtMs);
  if (serverDurationMs < 0) {
    return {
      valid: false,
      serverDurationMs,
      driftMs: Math.abs(serverDurationMs - clientDurationMs),
      reason: 'Timestamp do servidor inconsistente.',
    };
  }

  const driftMs = Math.abs(serverDurationMs - clientDurationMs);
  if (driftMs > maxDriftMs) {
    return {
      valid: false,
      serverDurationMs,
      driftMs,
      reason: `Divergência de ${driftMs}ms entre cliente e servidor.`,
    };
  }

  return {
    valid: true,
    serverDurationMs,
    driftMs,
  };
}

/**
 * Resolves a "Duvidar" challenge against the previous player's turn.
 * - If previous player actually missed (or failed server validation), previous player is eliminated.
 * - If previous player actually hit within tolerance and was valid, the challenger is eliminated.
 */
export function resolveDoubt(
  previousResult: TurnPlayResult,
  challengerUid: string
): DoubtResolution {
  const previousWasValidHit = previousResult.isHit && previousResult.serverValid;

  if (!previousWasValidHit) {
    return {
      doubtSuccess: true,
      eliminatedUid: previousResult.playerUid,
      survivorUid: challengerUid,
      previousPlayerUid: previousResult.playerUid,
      challengerUid,
      reason: previousResult.serverValid
        ? `${previousResult.playerName} marcou ${previousResult.markedSeconds.toFixed(3)}s (diferença de ${formatSignedDiff(previousResult.diffSeconds)}s) e estava fora da margem de ±${previousResult.toleranceSeconds.toFixed(2)}s!`
        : `${previousResult.playerName} teve inconsistência na validação de tempo do servidor!`,
    };
  }

  return {
    doubtSuccess: false,
    eliminatedUid: challengerUid,
    survivorUid: previousResult.playerUid,
    previousPlayerUid: previousResult.playerUid,
    challengerUid,
    reason: `${previousResult.playerName} acertou dentro da margem (±${previousResult.toleranceSeconds.toFixed(2)}s) marcando ${previousResult.markedSeconds.toFixed(3)}s! Quem duvidou foi eliminado.`,
  };
}

/**
 * Finds the next active (non-eliminated) player index in circular turn order.
 */
export function getNextActivePlayerIndex(
  playerOrder: string[],
  currentIndex: number,
  eliminatedUids: string[]
): number {
  if (playerOrder.length === 0) return 0;
  for (let offset = 1; offset <= playerOrder.length; offset++) {
    const candidateIdx = (currentIndex + offset) % playerOrder.length;
    if (!eliminatedUids.includes(playerOrder[candidateIdx])) {
      return candidateIdx;
    }
  }
  return currentIndex;
}

/**
 * Returns the surviving winner UID when only 1 player remains active.
 */
export function determineWinner(
  playerOrder: string[],
  eliminatedUids: string[]
): string | null {
  const alive = playerOrder.filter((uid) => !eliminatedUids.includes(uid));
  if (alive.length === 1) return alive[0];
  if (alive.length === 0 && playerOrder.length > 0) return playerOrder[0];
  return null;
}

/**
 * Calculates points awarded at the end of a Pare no Tempo match.
 * Training mode ("visible") awards 0 extra points.
 */
export function calculateStopInTimePoints(
  isWinner: boolean,
  hitsCount: number,
  timerMode: TimerMode
): number {
  if (timerMode === 'visible') {
    return 0;
  }
  const safeHits = Math.max(0, hitsCount);
  return isWinner ? 150 + safeHits * 25 : 35 + safeHits * 15;
}

export function formatSignedDiff(diffSeconds: number): string {
  const sign = diffSeconds >= 0 ? '+' : '-';
  return `${sign}${Math.abs(diffSeconds).toFixed(3)}`;
}
