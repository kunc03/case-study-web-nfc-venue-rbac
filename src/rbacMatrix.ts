import type {
  ActorIdentity,
  AuthorizationContext,
  AuthorizationDecision,
  VenuePermission,
  VenueRole,
} from './types.ts'

export const ALL_VENUE_PERMISSIONS: readonly VenuePermission[] = [
  'venue.settings.read',
  'venue.settings.write',
  'venue.staff.read',
  'venue.staff.manage',
  'venue.billing.read',
  'venue.billing.manage',
  'member.directory.read',
  'member.profile.create',
  'member.profile.update',
  'member.nfc.bind',
  'member.nfc.revoke',
  'checkin.session.open',
  'checkin.session.close',
  'checkin.nfc.tap',
  'checkin.manual.override',
  'table.layout.read',
  'table.seat.assign',
  'table.seat.swap',
  'table.round.advance',
  'score.round.submit',
  'score.round.void',
  'score.adjustment.apply',
  'leaderboard.public.read',
  'leaderboard.publish',
  'audit.log.read',
  'audit.export.csv',
  'offline.outbox.force_purge',
] as const

const ROLE_PERMISSION_MATRIX: Record<VenueRole, readonly VenuePermission[]> = {
  owner: ALL_VENUE_PERMISSIONS,
  manager: [
    'venue.settings.read',
    'venue.settings.write',
    'venue.staff.read',
    'venue.staff.manage',
    'venue.billing.read',
    'member.directory.read',
    'member.profile.create',
    'member.profile.update',
    'member.nfc.bind',
    'member.nfc.revoke',
    'checkin.session.open',
    'checkin.session.close',
    'checkin.nfc.tap',
    'checkin.manual.override',
    'table.layout.read',
    'table.seat.assign',
    'table.seat.swap',
    'table.round.advance',
    'score.round.submit',
    'score.round.void',
    'score.adjustment.apply',
    'leaderboard.public.read',
    'leaderboard.publish',
    'audit.log.read',
    'audit.export.csv',
  ],
  floor_staff: [
    'member.directory.read',
    'member.profile.create',
    'member.nfc.bind',
    'checkin.session.open',
    'checkin.session.close',
    'checkin.nfc.tap',
    'table.layout.read',
    'table.seat.assign',
    'table.seat.swap',
    'leaderboard.public.read',
  ],
  scorekeeper: [
    'member.directory.read',
    'table.layout.read',
    'table.round.advance',
    'score.round.submit',
    'score.round.void',
    'leaderboard.public.read',
  ],
  cashier: [
    'venue.billing.read',
    'venue.billing.manage',
    'member.directory.read',
    'checkin.session.open',
    'checkin.session.close',
    'leaderboard.public.read',
  ],
  player_guest: ['leaderboard.public.read'],
}

export function getRolePermissions(role: VenueRole): ReadonlySet<VenuePermission> {
  return new Set(ROLE_PERMISSION_MATRIX[role])
}

/**
 * Shared RBAC policy check designed to mirror UI guards, document rules,
 * and serverless endpoints with identical venue scoping semantics.
 */
export function authorizeAction(
  actor: ActorIdentity,
  permission: VenuePermission,
  context: AuthorizationContext,
): AuthorizationDecision {
  const isPublicRead = permission === 'leaderboard.public.read'
  if (!isPublicRead && !actor.assignedVenueIds.includes(context.venueId)) {
    return {
      allowed: false,
      permission,
      reason: `Actor "${actor.userId}" is not assigned to venue "${context.venueId}"`,
    }
  }

  const allowedSet = getRolePermissions(actor.role)
  if (!allowedSet.has(permission)) {
    return {
      allowed: false,
      permission,
      reason: `Role "${actor.role}" lacks permission "${permission}"`,
    }
  }

  return {
    allowed: true,
    permission,
  }
}
