export type TimerMode = 'hidden' | 'hide_after_05s' | 'visible';

export interface UserProfile {
  uid: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  avatarId?: string;
  avatarFrame: 'bronze' | 'silver' | 'gold' | 'emerald' | 'cosmic';
  profilePin?: string;
  points: number;
  level: number;
  wins: number;
  losses: number;
  correctAnswers: number;
  createdAt: string;
  updatedAt: string;
}

export interface Room {
  id: string;
  code: string;
  name: string;
  password?: string;
  hasPassword: boolean;
  hostId: string;
  hostName: string;
  maxPlayers: number;
  playerCount: number;
  status: 'waiting' | 'in_game' | 'finished' | 'closed';
  selectedGameId: string;
  timerMode: TimerMode;
  toleranceSeconds: number;
  createdAt: string;
  updatedAt: string;
}

export interface RoomMember {
  userId: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  avatarFrame: 'bronze' | 'silver' | 'gold' | 'emerald' | 'cosmic';
  level: number;
  isHost: boolean;
  status: 'ready' | 'not_ready' | 'playing';
  lastSeenAt?: string;
  joinedAt: string;
}

export interface MatchPlayerSummary {
  uid: string;
  displayName: string;
  username: string;
  avatarFrame: string;
  score: number;
  isWinner: boolean;
  pointsEarned: number;
}

export interface MatchHistoryItem {
  matchId: string;
  roomId: string;
  gameId: string;
  gameTitle: string;
  winnerUid: string;
  winnerName: string;
  playerUids: string[];
  playerSummary: MatchPlayerSummary[];
  createdAt: string;
}

export interface GameModuleProps {
  room: Room;
  members: RoomMember[];
  currentUser: UserProfile;
  isHost: boolean;
  onFinishMatch: (results: {
    winnerUid: string;
    scores: Record<string, number>;
    pointsByUid?: Record<string, number>;
    hitsByUid?: Record<string, number>;
  }) => Promise<void>;
  onExitGame: () => void;
}

export interface GameModule {
  id: string;
  title: string;
  tagline: string;
  description: string;
  category: 'reflex' | 'puzzle' | 'strategy' | 'trivia';
  icon: string;
  minPlayers: number;
  maxPlayers: number;
  roundDurationSeconds: number;
  difficulty: 'Fácil' | 'Médio' | 'Difícil' | 'Intenso';
  available: boolean;
  rules: string[];
  component?: React.ComponentType<GameModuleProps>;
}
