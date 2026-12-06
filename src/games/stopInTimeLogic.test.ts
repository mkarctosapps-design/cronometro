import test from 'node:test';
import assert from 'node:assert/strict';
import {
  shouldShowTimerDisplay,
  evaluateStopResult,
  validateServerTiming,
  resolveDoubt,
  getNextActivePlayerIndex,
  determineWinner,
  calculateStopInTimePoints,
  generateRoundTargetSeconds,
  TurnPlayResult,
} from './stopInTimeLogic';

test('shouldShowTimerDisplay respects all three timer modes', () => {
  // Hidden mode: never visible while running, visible only when stopped
  assert.equal(shouldShowTimerDisplay('hidden', 100, false), false);
  assert.equal(shouldShowTimerDisplay('hidden', 2000, false), false);
  assert.equal(shouldShowTimerDisplay('hidden', 2000, true), true);

  // Hide after 0.5s: visible < 500ms, hidden >= 500ms, visible when stopped
  assert.equal(shouldShowTimerDisplay('hide_after_05s', 250, false), true);
  assert.equal(shouldShowTimerDisplay('hide_after_05s', 500, false), false);
  assert.equal(shouldShowTimerDisplay('hide_after_05s', 1500, false), false);
  assert.equal(shouldShowTimerDisplay('hide_after_05s', 1500, true), true);

  // Visible mode: always visible
  assert.equal(shouldShowTimerDisplay('visible', 0, false), true);
  assert.equal(shouldShowTimerDisplay('visible', 2500, false), true);
});

test('evaluateStopResult checks tolerance boundary accurately', () => {
  const hitExact = evaluateStopResult(2000, 2.0, 0.05);
  assert.equal(hitExact.isHit, true);
  assert.equal(hitExact.diffSeconds, 0);

  const hitEdge = evaluateStopResult(2050, 2.0, 0.05);
  assert.equal(hitEdge.isHit, true);
  assert.equal(hitEdge.diffSeconds, 0.05);

  const hitNegativeEdge = evaluateStopResult(1950, 2.0, 0.05);
  assert.equal(hitNegativeEdge.isHit, true);
  assert.equal(hitNegativeEdge.diffSeconds, -0.05);

  const missOver = evaluateStopResult(2065, 2.0, 0.05);
  assert.equal(missOver.isHit, false);
  assert.equal(missOver.diffSeconds, 0.065);
});

test('validateServerTiming catches tampered client durations', () => {
  const valid = validateServerTiming(2010, 10000, 12150);
  assert.equal(valid.valid, true);
  assert.equal(valid.serverDurationMs, 2150);

  // Client claims 2000ms, server observed 7000ms -> tampered/stalled
  const tampered = validateServerTiming(2000, 10000, 17000);
  assert.equal(tampered.valid, false);
});

test('resolveDoubt eliminates previous player on miss and challenger on hit', () => {
  const missedTurn: TurnPlayResult = {
    turnNumber: 1,
    roundNumber: 1,
    playerUid: 'p1',
    playerName: 'Alice',
    targetSeconds: 2.0,
    toleranceSeconds: 0.05,
    markedMs: 2210,
    markedSeconds: 2.21,
    diffSeconds: 0.21,
    absDiffSeconds: 0.21,
    isHit: false,
    serverDurationMs: 2220,
    serverValid: true,
    createdAt: new Date().toISOString(),
  };

  const doubtOnMiss = resolveDoubt(missedTurn, 'p2');
  assert.equal(doubtOnMiss.doubtSuccess, true);
  assert.equal(doubtOnMiss.eliminatedUid, 'p1');

  const hitTurn: TurnPlayResult = {
    ...missedTurn,
    markedMs: 2020,
    markedSeconds: 2.02,
    diffSeconds: 0.02,
    absDiffSeconds: 0.02,
    isHit: true,
  };

  const doubtOnHit = resolveDoubt(hitTurn, 'p2');
  assert.equal(doubtOnHit.doubtSuccess, false);
  assert.equal(doubtOnHit.eliminatedUid, 'p2');
});

test('turn rotation and winner determination handle eliminations', () => {
  const order = ['u1', 'u2', 'u3'];
  const eliminated = ['u2'];

  assert.equal(getNextActivePlayerIndex(order, 0, eliminated), 2);
  assert.equal(getNextActivePlayerIndex(order, 2, eliminated), 0);
  assert.equal(determineWinner(order, eliminated), null);

  assert.equal(determineWinner(order, ['u2', 'u3']), 'u1');
});

test('calculateStopInTimePoints gives 0 in visible training mode', () => {
  assert.equal(calculateStopInTimePoints(true, 3, 'visible'), 0);
  assert.equal(calculateStopInTimePoints(false, 2, 'visible'), 0);
  assert.equal(calculateStopInTimePoints(true, 2, 'hidden'), 200);
  assert.equal(calculateStopInTimePoints(false, 1, 'hide_after_05s'), 50);
});

test('generateRoundTargetSeconds returns 2.00 on round 1', () => {
  assert.equal(generateRoundTargetSeconds(1), 2.0);
  assert.ok(generateRoundTargetSeconds(2) > 0);
});
