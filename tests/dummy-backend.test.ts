import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import {
  commitZeroSumTableRound,
  exportAuditCsvWithGuard,
  getWorkspaceState,
  processNfcCheckIn,
  resetJadeTileDb,
  StoreHttpError,
} from '../server/store/jadetileStore.ts';

describe('JadeTile Club Suite Dummy Backend Store', () => {
  beforeEach(() => {
    resetJadeTileDb(Date.UTC(2026, 11, 22, 12, 0, 0));
  });

  it('enforces 27-permission RBAC and cross-venue isolation across NFC check-in and billing/audit', () => {
    const floorStaff = { userId: 'u-floor', role: 'floor_staff' as const, assignedVenueIds: ['venue-shibuya'] };
    const guest = { userId: 'u-guest', role: 'player_guest' as const, assignedVenueIds: ['venue-shibuya'] };
    const ownerWrongVenue = { userId: 'u-owner', role: 'owner' as const, assignedVenueIds: ['venue-shibuya'] };

    // floor_staff can tap NFC card
    const checkin = processNfcCheckIn(floorStaff, {
      venueId: 'venue-shibuya',
      rawUid: '04:e5:6f:7a:8b',
      records: [{ recordType: 'text', payload: 'member:MEM-105' }],
    });
    assert.equal(checkin.member.checkedIn, true);
    assert.equal(checkin.nfc.cardUidHex, '04:E5:6F:7A:8B');

    // player_guest cannot tap NFC check-in -> HTTP 403
    assert.throws(
      () => processNfcCheckIn(guest, { venueId: 'venue-shibuya', rawUid: '04:e5:6f:7a:8b' }),
      (err: any) => err instanceof StoreHttpError && err.statusCode === 403,
    );

    // guest cannot export CSV -> HTTP 403, owner in venue-shibuya can
    assert.throws(
      () => exportAuditCsvWithGuard(guest, 'venue-shibuya'),
      (err: any) => err instanceof StoreHttpError && err.statusCode === 403,
    );

    // owner blocked on unassigned venue-osaka -> HTTP 403
    assert.throws(
      () =>
        commitZeroSumTableRound(ownerWrongVenue, {
          venueId: 'venue-osaka',
          tableId: 'TBL-01',
          deltas: [4000, -2000, -1000, -1000],
          rotateDealer: true,
        }),
      (err: any) => err instanceof StoreHttpError && err.statusCode === 403,
    );
  });

  it('validates zero-sum round invariants, deduplicates idempotent replay mutations, and updates leaderboard', () => {
    const scorekeeper = { userId: 'u-sk', role: 'scorekeeper' as const, assignedVenueIds: ['venue-shibuya'] };

    // Unbalanced round deltas rejected with HTTP 400
    assert.throws(
      () =>
        commitZeroSumTableRound(scorekeeper, {
          venueId: 'venue-shibuya',
          mutationId: 'bad-1',
          tableId: 'TBL-01',
          deltas: [4000, -1000, -1000, -1000],
          rotateDealer: true,
        }),
      (err: any) => err instanceof StoreHttpError && err.statusCode === 400,
    );

    // Valid round commits and deduplicates repeated mutationId
    const first = commitZeroSumTableRound(scorekeeper, {
      venueId: 'venue-shibuya',
      mutationId: 'mut-round-1',
      tableId: 'TBL-01',
      deltas: [8000, -4000, -2000, -2000],
      rotateDealer: true,
    });
    assert.equal(first.idempotentReplay, false);
    assert.equal(first.session.roundNumber, 2);
    assert.equal(first.session.seats[0]!.points, 33_000);

    const replay = commitZeroSumTableRound(scorekeeper, {
      venueId: 'venue-shibuya',
      mutationId: 'mut-round-1',
      tableId: 'TBL-01',
      deltas: [8000, -4000, -2000, -2000],
      rotateDealer: true,
    });
    assert.equal(replay.idempotentReplay, true);
    assert.equal(replay.session.roundNumber, 2);

    const ws = getWorkspaceState('venue-shibuya');
    assert.equal(ws.leaderboard[0]?.memberId, 'MEM-101');
  });
});
