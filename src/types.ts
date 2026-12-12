export type VenueRole =
  | 'owner'
  | 'manager'
  | 'floor_staff'
  | 'scorekeeper'
  | 'cashier'
  | 'player_guest'

export type VenuePermission =
  | 'venue.settings.read'
  | 'venue.settings.write'
  | 'venue.staff.read'
  | 'venue.staff.manage'
  | 'venue.billing.read'
  | 'venue.billing.manage'
  | 'member.directory.read'
  | 'member.profile.create'
  | 'member.profile.update'
  | 'member.nfc.bind'
  | 'member.nfc.revoke'
  | 'checkin.session.open'
  | 'checkin.session.close'
  | 'checkin.nfc.tap'
  | 'checkin.manual.override'
  | 'table.layout.read'
  | 'table.seat.assign'
  | 'table.seat.swap'
  | 'table.round.advance'
  | 'score.round.submit'
  | 'score.round.void'
  | 'score.adjustment.apply'
  | 'leaderboard.public.read'
  | 'leaderboard.publish'
  | 'audit.log.read'
  | 'audit.export.csv'
  | 'offline.outbox.force_purge'

export interface ActorIdentity {
  userId: string
  role: VenueRole
  assignedVenueIds: readonly string[]
}

export interface AuthorizationContext {
  venueId: string
  targetMemberId?: string
}

export interface AuthorizationDecision {
  allowed: boolean
  permission: VenuePermission
  reason?: string
}

export type SeatWind = 'east' | 'south' | 'west' | 'north'

export interface NfcCheckInResult {
  cardUidHex: string
  memberTagId: string | null
  source: 'ndef_record' | 'uid_only'
}

export interface SeatedPlayer {
  memberId: string
  cardUidHex: string
  seatWind: SeatWind
  points: number
}

export interface TableSessionState {
  tableId: string
  venueId: string
  roundNumber: number
  dealerIndex: number
  seats: SeatedPlayer[]
}

export interface OutboxMutation<TPayload = unknown> {
  mutationId: string
  entityScopeKey: string
  sequenceNumber: number
  createdAtMs: number
  attempts: number
  nextAttemptAtMs: number
  status: 'pending' | 'in_flight' | 'synced' | 'dead_letter'
  payload: TPayload
}
