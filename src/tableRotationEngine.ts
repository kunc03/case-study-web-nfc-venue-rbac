import type { NfcCheckInResult, SeatWind, SeatedPlayer, TableSessionState } from './types.ts'

const SEAT_WINDS: readonly SeatWind[] = ['east', 'south', 'west', 'north']

export interface NdefRecordSample {
  recordType: 'text' | 'url' | 'mime'
  payload: string
}

/**
 * Normalizes a hardware Web NFC UID and extracts an optional member tag ID
 * from NDEF text/URL records (e.g., "member:M-1042" or "https://venue.example/m/M-1042").
 */
export function parseNfcCheckInPayload(
  rawUid: string,
  records: readonly NdefRecordSample[] = [],
): NfcCheckInResult {
  const cleanedUid = rawUid.replace(/[^a-fA-F0-9]/g, '').toUpperCase()
  if (cleanedUid.length < 8 || cleanedUid.length % 2 !== 0) {
    throw new Error('Invalid NFC card UID format')
  }

  const cardUidHex = cleanedUid.match(/.{2}/g)!.join(':')

  for (const record of records) {
    if (record.recordType === 'text' && record.payload.startsWith('member:')) {
      const memberTagId = record.payload.slice('member:'.length).trim()
      if (memberTagId) {
        return { cardUidHex, memberTagId, source: 'ndef_record' }
      }
    }
    if (record.recordType === 'url') {
      const match = /\/m\/([A-Za-z0-9_-]+)$/.exec(record.payload.trim())
      if (match?.[1]) {
        return { cardUidHex, memberTagId: match[1], source: 'ndef_record' }
      }
    }
  }

  return {
    cardUidHex,
    memberTagId: null,
    source: 'uid_only',
  }
}

export function createTableSession(
  tableId: string,
  venueId: string,
  players: readonly { memberId: string; cardUidHex: string }[],
  initialPoints = 25_000,
): TableSessionState {
  if (players.length !== 4) {
    throw new Error('Table session requires exactly 4 seated players')
  }

  const uniqueMembers = new Set(players.map((p) => p.memberId))
  if (uniqueMembers.size !== 4) {
    throw new Error('Duplicate memberId in table seating')
  }

  const seats: SeatedPlayer[] = players.map((player, index) => ({
    memberId: player.memberId,
    cardUidHex: player.cardUidHex,
    seatWind: SEAT_WINDS[index]!,
    points: initialPoints,
  }))

  return {
    tableId,
    venueId,
    roundNumber: 1,
    dealerIndex: 0,
    seats,
  }
}

/**
 * Applies a round delta vector across the 4 seats while enforcing strict zero-sum
 * point conservation and rotating dealer/seat wind designations when advancing.
 */
export function submitZeroSumRound(
  session: TableSessionState,
  deltas: readonly [number, number, number, number],
  rotateDealer: boolean,
): TableSessionState {
  const netSum = deltas.reduce((sum, d) => sum + d, 0)
  if (netSum !== 0) {
    throw new Error(`Zero-sum invariant violated: round deltas sum to ${netSum}`)
  }

  const nextDealerIndex = rotateDealer
    ? (session.dealerIndex + 1) % 4
    : session.dealerIndex

  const nextSeats: SeatedPlayer[] = session.seats.map((seat, idx) => {
    const rotatedWindIndex = (idx - nextDealerIndex + 4) % 4
    return {
      ...seat,
      points: seat.points + deltas[idx]!,
      seatWind: SEAT_WINDS[rotatedWindIndex]!,
    }
  })

  return {
    ...session,
    roundNumber: session.roundNumber + 1,
    dealerIndex: nextDealerIndex,
    seats: nextSeats,
  }
}
