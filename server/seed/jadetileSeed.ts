import { createTableSession } from '../../src/tableRotationEngine.ts';
import type { TableSessionState } from '../../src/types.ts';

export interface SeedMember {
  memberId: string;
  name: string;
  cardUidHex: string;
  tier: string;
  checkedIn: boolean;
  totalPoints: number;
  sessionsPlayed: number;
}

export interface AuditEntry {
  id: string;
  actorRole: string;
  action: string;
  allowed: boolean;
  detail: string;
  atIso: string;
}

export interface JadeTileDatabase {
  tables: TableSessionState[];
  members: SeedMember[];
  processedMutationIds: string[];
  auditLogs: AuditEntry[];
}

export function createSeedJadeTileDb(nowMs = Date.now()): JadeTileDatabase {
  const members: SeedMember[] = [
    { memberId: 'MEM-101', name: 'Kenji Takahashi', cardUidHex: '04:A1:2B:C3:D4', tier: 'Gold', checkedIn: true, totalPoints: 33_000, sessionsPlayed: 4 },
    { memberId: 'MEM-102', name: 'Yuki Sato', cardUidHex: '04:B2:3C:4D:5E', tier: 'Silver', checkedIn: true, totalPoints: 29_500, sessionsPlayed: 3 },
    { memberId: 'MEM-103', name: 'Hana Kobayashi', cardUidHex: '04:C3:4D:5E:6F', tier: 'Gold', checkedIn: true, totalPoints: 26_200, sessionsPlayed: 4 },
    { memberId: 'MEM-104', name: 'Ren Suzuki', cardUidHex: '04:D4:5E:6F:7A', tier: 'Bronze', checkedIn: true, totalPoints: 21_300, sessionsPlayed: 2 },
    { memberId: 'MEM-105', name: 'Aoi Tanaka', cardUidHex: '04:E5:6F:7A:8B', tier: 'Guest', checkedIn: false, totalPoints: 25_000, sessionsPlayed: 1 },
  ];

  const t1 = createTableSession(
    'TBL-01',
    'venue-shibuya',
    members.slice(0, 4).map((m) => ({ memberId: m.memberId, cardUidHex: m.cardUidHex })),
    25_000,
  );

  return {
    tables: [t1],
    members,
    processedMutationIds: [],
    auditLogs: [
      {
        id: 'aud-init-1',
        actorRole: 'owner',
        action: 'venue.session.bootstrap',
        allowed: true,
        detail: 'Initialized Shibuya Riichi Lounge (venue-shibuya) with TBL-01 and 27-permission RBAC policy.',
        atIso: new Date(nowMs - 60_000).toISOString(),
      },
    ],
  };
}
