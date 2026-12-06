import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRoomMemberPayload,
  shouldLeaveLobbyOnMemberUpdate,
  sortRoomMembers,
  buildInitialStopInTimeMatch,
} from './roomHelpers';
import { RoomMember, UserProfile } from '../types';

const baseProfile: UserProfile = {
  uid: 'user_2',
  username: 'ana_cronos',
  displayName: 'Ana',
  avatarUrl: '',
  avatarFrame: 'bronze',
  points: 100,
  level: 2,
  wins: 1,
  losses: 0,
  correctAnswers: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

test('buildRoomMemberPayload sets host to ready and non-host to not_ready by default', () => {
  const nonHost = buildRoomMemberPayload(baseProfile, 'user_1');
  assert.equal(nonHost.isHost, false);
  assert.equal(nonHost.status, 'not_ready');

  const host = buildRoomMemberPayload(baseProfile, 'user_2');
  assert.equal(host.isHost, true);
  assert.equal(host.status, 'ready');
});

test('buildRoomMemberPayload preserves existing status and joinedAt on re-entry', () => {
  const existing: Partial<RoomMember> = {
    status: 'ready',
    joinedAt: '2026-01-01T00:00:00.000Z',
  };
  const rejoined = buildRoomMemberPayload(baseProfile, 'user_1', existing);
  assert.equal(rejoined.status, 'ready');
  assert.equal(rejoined.joinedAt, '2026-01-01T00:00:00.000Z');
});

test('shouldLeaveLobbyOnMemberUpdate does not kick user who has not been registered yet', () => {
  assert.equal(shouldLeaveLobbyOnMemberUpdate(false, false, 2), false);
  assert.equal(shouldLeaveLobbyOnMemberUpdate(true, false, 1), true);
  assert.equal(shouldLeaveLobbyOnMemberUpdate(true, true, 2), false);
});

test('sortRoomMembers places host first then sorts by join timestamp', () => {
  const m1: RoomMember = {
    userId: 'u2',
    username: 'b',
    displayName: 'B',
    avatarUrl: '',
    avatarFrame: 'bronze',
    level: 1,
    isHost: false,
    status: 'ready',
    joinedAt: '2026-01-01T00:01:00.000Z',
  };
  const m2: RoomMember = {
    userId: 'u1',
    username: 'a',
    displayName: 'A',
    avatarUrl: '',
    avatarFrame: 'silver',
    level: 3,
    isHost: true,
    status: 'ready',
    joinedAt: '2026-01-01T00:02:00.000Z',
  };
  const sorted = sortRoomMembers([m1, m2]);
  assert.deepEqual(sorted.map((m) => m.userId), ['u1', 'u2']);
});

test('buildInitialStopInTimeMatch falls back to host uid if members list is empty', () => {
  const match = buildInitialStopInTimeMatch(
    { id: 'ABC123', timerMode: 'hide_after_05s', toleranceSeconds: 0.1 },
    [],
    'host_uid',
    0,
    1000
  );
  assert.deepEqual(match.playerOrder, ['host_uid']);
  assert.equal(match.activePlayerUid, 'host_uid');
  assert.equal(match.timerMode, 'hide_after_05s');
  assert.equal(match.toleranceSeconds, 0.1);
  assert.equal(match.phase, 'waiting_turn');
});
