import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateLevel, calculatePointsAward } from './levels';

test('calculateLevel returns Level 1 for 0 points', () => {
  const result = calculateLevel(0);
  assert.equal(result.level, 1);
  assert.equal(result.title, 'Novato Temporal');
  assert.equal(result.frame, 'bronze');
  assert.equal(result.progressPercent, 0);
});

test('calculateLevel scales properly to higher tiers', () => {
  // Level 1: 0..150
  // Level 2: 150..450 (150+300)
  // Level 6: needs 150 + 300 + 450 + 600 + 750 = 2250 pts
  const result = calculateLevel(2300);
  assert.equal(result.level, 6);
  assert.equal(result.title, 'Duelista Cronos');
  assert.equal(result.frame, 'silver');
});

test('calculatePointsAward handles wins and correct counts', () => {
  assert.equal(calculatePointsAward(true, 3), 100 + 3 * 20);
  assert.equal(calculatePointsAward(false, 0), 25);
  assert.equal(calculatePointsAward(false, 2), 25 + 40);
});
