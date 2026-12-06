import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME_CATALOG, getGameModule } from './registry';

test('GAME_CATALOG has Pare no Tempo as the first game', () => {
  assert.ok(GAME_CATALOG.length >= 3);
  assert.equal(GAME_CATALOG[0].id, 'stop-in-time');
  assert.equal(GAME_CATALOG[0].title, 'Pare no Tempo');
  assert.equal(GAME_CATALOG[0].available, true);
  assert.ok(GAME_CATALOG[0].component);
});

test('getGameModule finds reaction-duel and stop-in-time', () => {
  const stopGame = getGameModule('stop-in-time');
  assert.ok(stopGame);
  assert.equal(stopGame?.available, true);

  const reactionGame = getGameModule('reaction-duel');
  assert.ok(reactionGame);
  assert.equal(reactionGame?.id, 'reaction-duel');
  assert.equal(reactionGame?.available, true);
});

test('getGameModule handles unknown id', () => {
  const game = getGameModule('non-existent-game');
  assert.equal(game, undefined);
});
