export interface LevelInfo {
  level: number;
  title: string;
  frame: 'bronze' | 'silver' | 'gold' | 'emerald' | 'cosmic';
  frameLabel: string;
  badge: string;
  pointsForCurrentLevel: number;
  pointsForNextLevel: number;
  progressPercent: number;
}

export const LEVEL_TIERS = [
  { minLevel: 1, maxLevel: 5, title: 'Novato Temporal', frame: 'bronze' as const, frameLabel: 'Bronze do Tempo', badge: '⏳' },
  { minLevel: 6, maxLevel: 12, title: 'Duelista Cronos', frame: 'silver' as const, frameLabel: 'Prata Reluzente', badge: '⚡' },
  { minLevel: 13, maxLevel: 20, title: 'Mestre do Tempo', frame: 'gold' as const, frameLabel: 'Ouro Solar', badge: '👑' },
  { minLevel: 21, maxLevel: 30, title: 'Guardião Quântico', frame: 'emerald' as const, frameLabel: 'Esmeralda Mística', badge: '💎' },
  { minLevel: 31, maxLevel: 999, title: 'Lenda do Multiverso', frame: 'cosmic' as const, frameLabel: 'Cósmico Infinito', badge: '🌌' },
];

/**
 * Calculates user level based on accumulated points.
 * Level 1 requires 0 pts. Each level needs 150 * level points.
 */
export function calculateLevel(points: number): LevelInfo {
  const safePoints = Math.max(0, Math.floor(points || 0));
  
  let currentLevel = 1;
  let accumulated = 0;
  
  while (true) {
    const costForNext = currentLevel * 150;
    if (safePoints < accumulated + costForNext) {
      const pointsInLevel = safePoints - accumulated;
      const progressPercent = Math.min(100, Math.max(0, Math.round((pointsInLevel / costForNext) * 100)));
      
      const tier = LEVEL_TIERS.find(t => currentLevel >= t.minLevel && currentLevel <= t.maxLevel) || LEVEL_TIERS[LEVEL_TIERS.length - 1];
      
      return {
        level: currentLevel,
        title: tier.title,
        frame: tier.frame,
        frameLabel: tier.frameLabel,
        badge: tier.badge,
        pointsForCurrentLevel: accumulated,
        pointsForNextLevel: accumulated + costForNext,
        progressPercent,
      };
    }
    accumulated += costForNext;
    currentLevel++;
  }
}

/**
 * Calculates points awarded at the end of a match.
 */
export function calculatePointsAward(won: boolean, correctCount = 0): number {
  const baseWin = won ? 100 : 25; // participation bonus even if lost
  const correctBonus = Math.max(0, correctCount) * 20;
  return baseWin + correctBonus;
}
