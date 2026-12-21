import { authorizeAction } from '../../src/rbacMatrix.ts';
import {
  type NdefRecordSample,
  parseNfcCheckInPayload,
  submitZeroSumRound,
} from '../../src/tableRotationEngine.ts';
import type { ActorIdentity, VenuePermission } from '../../src/types.ts';
import { createSeedJadeTileDb, type JadeTileDatabase } from '../seed/jadetileSeed.ts';

export class StoreHttpError extends Error {
  statusCode: number;
  code: string;

  constructor(statusCode: number, message: string, code = 'ERR_JADETILE') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

let _db: JadeTileDatabase | null = null;

export function getJadeTileDb(): JadeTileDatabase {
  if (!_db) {
    _db = createSeedJadeTileDb();
  }
  return _db;
}

export function resetJadeTileDb(nowMs = Date.now()): JadeTileDatabase {
  _db = createSeedJadeTileDb(nowMs);
  return _db;
}

function recordAudit(actorRole: string, action: string, allowed: boolean, detail: string) {
  const db = getJadeTileDb();
  db.auditLogs.unshift({
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    actorRole,
    action,
    allowed,
    detail,
    atIso: new Date().toISOString(),
  });
  if (db.auditLogs.length > 40) {
    db.auditLogs.length = 40;
  }
}

export function evaluateActorPermission(
  actor: ActorIdentity,
  permission: VenuePermission,
  venueId: string,
) {
  const decision = authorizeAction(actor, permission, { venueId });
  if (!decision.allowed) {
    recordAudit(actor.role, permission, false, decision.reason || 'Permission denied');
    throw new StoreHttpError(403, decision.reason || 'Forbidden by 27-permission RBAC', 'ERR_RBAC_FORBIDDEN');
  }
  return decision;
}

export function getWorkspaceState(venueId = 'venue-shibuya') {
  const db = getJadeTileDb();
  const leaderboard = [...db.members]
    .sort((a, b) => b.totalPoints - a.totalPoints)
    .map(({ memberId, name, totalPoints, sessionsPlayed }) => ({
      memberId,
      name,
      totalPoints,
      sessionsPlayed,
    }));

  return {
    venueId,
    tables: db.tables.filter((t) => t.venueId === venueId),
    members: db.members,
    leaderboard,
    auditLogs: db.auditLogs.slice(0, 20),
  };
}

export function processNfcCheckIn(
  actor: ActorIdentity,
  input: { venueId: string; rawUid: string; records?: NdefRecordSample[] },
) {
  evaluateActorPermission(actor, 'checkin.nfc.tap', input.venueId);

  let nfc;
  try {
    nfc = parseNfcCheckInPayload(input.rawUid, input.records || []);
  } catch (err: any) {
    throw new StoreHttpError(400, err?.message || 'Malformed NFC UID', 'ERR_NFC_UID');
  }

  const db = getJadeTileDb();
  let member =
    db.members.find((m) => (nfc.memberTagId && m.memberId === nfc.memberTagId) || m.cardUidHex === nfc.cardUidHex);

  if (!member) {
    member = {
      memberId: nfc.memberTagId || `MEM-${db.members.length + 101}`,
      name: `Walk-In Tag (${nfc.cardUidHex.slice(0, 8)})`,
      cardUidHex: nfc.cardUidHex,
      tier: 'Guest',
      checkedIn: true,
      totalPoints: 25_000,
      sessionsPlayed: 0,
    };
    db.members.push(member);
  } else {
    member.checkedIn = true;
    member.cardUidHex = nfc.cardUidHex;
  }

  recordAudit(
    actor.role,
    'checkin.nfc.tap',
    true,
    `NFC check-in succeeded for ${member.memberId} (${nfc.cardUidHex}) via ${nfc.source}.`,
  );

  return { nfc, member };
}

export function commitZeroSumTableRound(
  actor: ActorIdentity,
  input: {
    venueId: string;
    mutationId?: string;
    tableId: string;
    deltas: [number, number, number, number];
    rotateDealer: boolean;
  },
) {
  evaluateActorPermission(actor, 'score.round.submit', input.venueId);

  const db = getJadeTileDb();
  const idx = db.tables.findIndex((t) => t.tableId === input.tableId && t.venueId === input.venueId);
  if (idx === -1) {
    throw new StoreHttpError(404, `Table ${input.tableId} not found in venue ${input.venueId}`, 'ERR_TABLE_NOT_FOUND');
  }

  // Idempotent mutationId deduplication (matches OfflineOutboxQueue semantics)
  if (input.mutationId && db.processedMutationIds.includes(input.mutationId)) {
    return { idempotentReplay: true, session: db.tables[idx]! };
  }

  let updated;
  try {
    updated = submitZeroSumRound(db.tables[idx]!, input.deltas, input.rotateDealer);
  } catch (err: any) {
    throw new StoreHttpError(400, err?.message || 'Zero-sum check failed', 'ERR_ZERO_SUM');
  }

  db.tables[idx] = updated;
  if (input.mutationId) {
    db.processedMutationIds.push(input.mutationId);
  }

  // Update leaderboard points cleanly
  updated.seats.forEach((seat, seatIdx) => {
    const m = db.members.find((row) => row.memberId === seat.memberId);
    if (m) {
      m.totalPoints += input.deltas[seatIdx]!;
      m.sessionsPlayed += 1;
    }
  });

  recordAudit(
    actor.role,
    'score.round.submit',
    true,
    `${input.tableId} committed Round ${updated.roundNumber - 1} deltas ${JSON.stringify(input.deltas)} (mutation=${input.mutationId || 'direct'}).`,
  );

  return { idempotentReplay: false, session: updated };
}

export function exportAuditCsvWithGuard(actor: ActorIdentity, venueId: string): string {
  evaluateActorPermission(actor, 'audit.export.csv', venueId);
  const db = getJadeTileDb();
  const lines = [
    'id,actorRole,action,allowed,detail,atIso',
    ...db.auditLogs.map((a) =>
      [a.id, a.actorRole, a.action, String(a.allowed), a.detail, a.atIso]
        .map((v) => `"${v.replace(/"/g, '""')}"`)
        .join(','),
    ),
  ];
  return lines.join('\n');
}
