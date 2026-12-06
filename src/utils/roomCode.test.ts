import test from 'node:test';
import assert from 'node:assert/strict';
import { generateRoomCode, isValidRoomCode, formatRoomCodeDisplay } from './roomCode';

test('generateRoomCode produces a valid 6-char string', () => {
  const code = generateRoomCode();
  assert.equal(code.length, 6);
  assert.equal(isValidRoomCode(code), true);
  // Ensure no ambiguous chars like 0, O, 1, I
  assert.equal(/[01OI]/.test(code), false);
});

test('isValidRoomCode validates properly', () => {
  assert.equal(isValidRoomCode('ABC234'), true);
  assert.equal(isValidRoomCode('abc234'), true); // trims and uppercases
  assert.equal(isValidRoomCode('12345'), false); // too short
  assert.equal(isValidRoomCode('ABC1234'), false); // too long
  assert.equal(isValidRoomCode('ABC@#$'), false); // invalid chars
});

test('formatRoomCodeDisplay produces split format', () => {
  assert.equal(formatRoomCodeDisplay('K9M4P2'), 'K9M-4P2');
});
