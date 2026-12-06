import { Room, RoomMember, TimerMode, UserProfile } from '../types';
import { generateRoundTargetSeconds } from '../games/stopInTimeLogic';

export interface StopInTimeMatchSeed {
  matchId: string;
  gameId: string;
  phase: 'waiting_turn';
  roundNumber: number;
  targetSeconds: number;
  toleranceSeconds: number;
  timerMode: TimerMode;
  playerOrder: string[];
  eliminatedUids: string[];
  currentTurnIndex: number;
  activePlayerUid: string;
  turnDeadlineMs: number;
  lastResult: null;
  lastEvent: {
    id: string;
    type: 'rematch';
    title: string;
    message: string;
  } | null;
  scores: Record<string, number>;
  hitsByUid: Record<string, number>;
  winnerUid: null;
  rematchCount: number;
  updatedAt: string;
}

export function buildRoomMemberPayload(
  profile: UserProfile,
  hostId: string,
  existingMember?: Partial<RoomMember> | null
): RoomMember {
  const isHost = hostId === profile.uid;
  const preservedStatus =
    existingMember?.status === 'ready' ||
    existingMember?.status === 'not_ready' ||
    existingMember?.status === 'playing'
      ? existingMember.status
      : isHost
      ? 'ready'
      : 'not_ready';

  const now = new Date().toISOString();
  return {
    userId: profile.uid,
    username: profile.username,
    displayName: profile.displayName,
    avatarUrl: profile.avatarUrl || '',
    avatarFrame: profile.avatarFrame || 'bronze',
    level: profile.level || 1,
    isHost,
    status: preservedStatus,
    lastSeenAt: now,
    joinedAt: existingMember?.joinedAt || now,
  };
}

export function shouldLeaveLobbyOnMemberUpdate(
  wasPreviouslyMember: boolean,
  isCurrentlyMember: boolean,
  totalMembersInSnapshot: number
): boolean {
  if (!wasPreviouslyMember) {
    return false;
  }
  return !isCurrentlyMember && totalMembersInSnapshot >= 0;
}

export function sortRoomMembers(members: RoomMember[]): RoomMember[] {
  return [...members].sort((a, b) => {
    if (a.isHost !== b.isHost) return a.isHost ? -1 : 1;
    const aJoin = a.joinedAt ? new Date(a.joinedAt).getTime() : 0;
    const bJoin = b.joinedAt ? new Date(b.joinedAt).getTime() : 0;
    if (aJoin !== bJoin) return aJoin - bJoin;
    return a.userId.localeCompare(b.userId);
  });
}

export function buildInitialStopInTimeMatch(
  room: Pick<Room, 'id' | 'timerMode' | 'toleranceSeconds'>,
  members: RoomMember[],
  fallbackUid: string,
  rematchNumber = 0,
  nowMs = Date.now()
): StopInTimeMatchSeed {
  const sorted = sortRoomMembers(members);
  const rawOrder = sorted.map((m) => m.userId).filter(Boolean);
  const playerOrder = rawOrder.length > 0 ? rawOrder : [fallbackUid];

  const scores: Record<string, number> = {};
  const hitsByUid: Record<string, number> = {};
  playerOrder.forEach((uid) => {
    scores[uid] = 0;
    hitsByUid[uid] = 0;
  });

  return {
    matchId: `${room.id}_${nowMs}`,
    gameId: 'stop-in-time',
    phase: 'waiting_turn',
    roundNumber: 1,
    targetSeconds: generateRoundTargetSeconds(1),
    toleranceSeconds: room.toleranceSeconds ?? 0.05,
    timerMode: room.timerMode || 'hidden',
    playerOrder,
    eliminatedUids: [],
    currentTurnIndex: 0,
    activePlayerUid: playerOrder[0],
    turnDeadlineMs: nowMs + 35000,
    lastResult: null,
    lastEvent:
      rematchNumber > 0
        ? {
            id: `ev_${nowMs}`,
            type: 'rematch',
            title: 'Revanche iniciada',
            message: 'Todos os jogadores voltaram para a arena.',
          }
        : null,
    scores,
    hitsByUid,
    winnerUid: null,
    rematchCount: rematchNumber,
    updatedAt: new Date(nowMs).toISOString(),
  };
}
