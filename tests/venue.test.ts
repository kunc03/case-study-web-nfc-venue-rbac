import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  ALL_VENUE_PERMISSIONS,
  authorizeAction,
  getRolePermissions,
} from '../src/rbacMatrix.ts'
import {
  createTableSession,
  parseNfcCheckInPayload,
  submitZeroSumRound,
} from '../src/tableRotationEngine.ts'
import { OfflineOutboxQueue } from '../src/offlineOutboxQueue.ts'

describe('rbacMatrix (27 permissions)', () => {
  it('defines exactly 27 unique permissions and grants all to owner within assigned venue', () => {
    assert.equal(new Set(ALL_VENUE_PERMISSIONS).size, 27)
    const owner = { userId: 'u-owner', role: 'owner' as const, assignedVenueIds: ['v-tokyo-1'] }

    for (const perm of ALL_VENUE_PERMISSIONS) {
      const res = authorizeAction(owner, perm, { venueId: 'v-tokyo-1' })
      assert.equal(res.allowed, true)
    }

    // Cross-venue isolation blocks even owner from unassigned venue
    const crossVenue = authorizeAction(owner, 'score.round.submit', { venueId: 'v-osaka-9' })
    assert.equal(crossVenue.allowed, false)
  })

  it('restricts scorekeeper and floor_staff appropriately', () => {
    const scorekeeper = {
      userId: 'u-sk',
      role: 'scorekeeper' as const,
      assignedVenueIds: ['v-1'],
    }
    assert.equal(authorizeAction(scorekeeper, 'score.round.submit', { venueId: 'v-1' }).allowed, true)
    assert.equal(authorizeAction(scorekeeper, 'venue.billing.manage', { venueId: 'v-1' }).allowed, false)
    assert.equal(getRolePermissions('player_guest').size, 1)
  })
})

describe('tableRotationEngine & Web NFC parsing', () => {
  it('normalizes Web NFC UID and extracts member tag from NDEF records', () => {
    const parsed = parseNfcCheckInPayload('04:a1-2b:c3:d4', [
      { recordType: 'url', payload: 'https://venue.example/m/MEM-88' },
    ])
    assert.equal(parsed.cardUidHex, '04:A1:2B:C3:D4')
    assert.equal(parsed.memberTagId, 'MEM-88')
    assert.equal(parsed.source, 'ndef_record')
  })

  it('enforces zero-sum point conservation and rotates dealer wind cleanly', () => {
    const session = createTableSession('tbl-1', 'v-1', [
      { memberId: 'm1', cardUidHex: '04:01:02:03' },
      { memberId: 'm2', cardUidHex: '04:01:02:04' },
      { memberId: 'm3', cardUidHex: '04:01:02:05' },
      { memberId: 'm4', cardUidHex: '04:01:02:06' },
    ])

    assert.throws(
      () => submitZeroSumRound(session, [4000, -1000, -1000, -1000], true),
      /Zero-sum/,
    )

    const next = submitZeroSumRound(session, [8000, -4000, -2000, -2000], true)
    assert.equal(next.roundNumber, 2)
    assert.equal(next.dealerIndex, 1)
    assert.equal(next.seats[0]!.points, 33_000)
    assert.equal(next.seats[1]!.seatWind, 'east')
    assert.equal(next.seats[0]!.seatWind, 'north')
  })
})

describe('OfflineOutboxQueue', () => {
  it('deduplicates mutationId and preserves causal head-of-line order per table', () => {
    const queue = new OfflineOutboxQueue<{ delta: number }>({ maxAttempts: 3, baseBackoffMs: 500 })

    assert.equal(queue.enqueue('mut-2', 'table:1', 2, { delta: 200 }, 1000), true)
    assert.equal(queue.enqueue('mut-1', 'table:1', 1, { delta: 100 }, 1001), true)
    assert.equal(queue.enqueue('mut-1', 'table:1', 1, { delta: 100 }, 1002), false)
    assert.equal(queue.enqueue('mut-t2', 'table:2', 1, { delta: 50 }, 1003), true)

    // Only sequence 1 of table:1 and sequence 1 of table:2 are dispatchable initially
    const head1 = queue.getDispatchableHeadPerScope(1005)
    assert.deepEqual(
      head1.map((h) => h.mutationId),
      ['mut-1', 'mut-t2'],
    )

    queue.markAttemptFailed('mut-1', 1005)
    assert.equal(queue.getDispatchableHeadPerScope(1200).some((h) => h.mutationId === 'mut-1'), false)
    assert.equal(queue.getDispatchableHeadPerScope(1600).some((h) => h.mutationId === 'mut-1'), true)

    queue.markSynced('mut-1')
    const head2 = queue.getDispatchableHeadPerScope(1600)
    assert.equal(head2.some((h) => h.mutationId === 'mut-2'), true)
  })
})
