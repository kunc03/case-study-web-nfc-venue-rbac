import { reactive, readonly } from 'vue';
import { OfflineOutboxQueue } from '../../src/offlineOutboxQueue.ts';
import type { TableSessionState, VenuePermission, VenueRole } from '../../src/types.ts';

export const TAP_DEBOUNCE_MS = 1500;

export interface RoundMutationPayload {
  tableId: string;
  deltas: [number, number, number, number];
  rotateDealer: boolean;
}

export interface VenueMemberRow {
  memberId: string;
  name: string;
  cardUidHex: string;
  tier: string;
  checkedIn: boolean;
}

export interface LeaderboardEntry {
  memberId: string;
  name: string;
  totalPoints: number;
  sessionsPlayed: number;
}

const outbox = new OfflineOutboxQueue<RoundMutationPayload>({
  maxAttempts: 3,
  baseBackoffMs: 800,
});

let seqCounter = 1;
const tapDebounceMap = new Map<string, number>();

export const venueState = reactive({
  activeRole: 'owner' as VenueRole,
  assignedVenues: ['venue-shibuya'] as string[],
  targetVenueId: 'venue-shibuya',
  networkOnline: true,
  tables: [] as TableSessionState[],
  members: [] as VenueMemberRow[],
  leaderboard: [] as LeaderboardEntry[],
  auditLogs: [] as Array<{ id: string; actorRole: string; action: string; allowed: boolean; detail: string; atIso: string }>,
  outboxItems: outbox.listAll(),
  pendingOutboxCount: 0,
  banner: null as { ok: boolean; text: string } | null,
});

function refreshOutboxSnapshot() {
  venueState.outboxItems = [...outbox.listAll()];
  venueState.pendingOutboxCount = outbox.getPendingCount();
}

export function getActorHeaders(): Record<string, string> {
  return {
    'content-type': 'application/json',
    'x-actor-role': venueState.activeRole,
    'x-actor-user': `actor-${venueState.activeRole}`,
    'x-assigned-venues': venueState.assignedVenues.join(','),
    'x-target-venue': venueState.targetVenueId,
  };
}

export async function fetchVenueWorkspace() {
  const res = await fetch(`/api/venue/workspace?venueId=${encodeURIComponent(venueState.targetVenueId)}`, {
    headers: getActorHeaders(),
  });
  if (res.ok) {
    const json = await res.json();
    venueState.tables = json.tables || [];
    venueState.members = json.members || [];
    venueState.leaderboard = json.leaderboard || [];
    venueState.auditLogs = json.auditLogs || [];
  }
}

export async function tapNfcCard(rawUid: string, ndefTextOrUrl?: string) {
  venueState.banner = null;
  const now = Date.now();
  const prevTap = tapDebounceMap.get(rawUid.toUpperCase());
  if (prevTap && now - prevTap < TAP_DEBOUNCE_MS) {
    venueState.banner = { ok: false, text: `Hardware NFC debounce collapsed duplicate read within ${TAP_DEBOUNCE_MS}ms.` };
    return;
  }
  tapDebounceMap.set(rawUid.toUpperCase(), now);

  const records = ndefTextOrUrl
    ? [{ recordType: ndefTextOrUrl.startsWith('http') ? 'url' : 'text', payload: ndefTextOrUrl }]
    : [];

  const res = await fetch('/api/checkin/nfc-tap', {
    method: 'POST',
    headers: getActorHeaders(),
    body: JSON.stringify({
      venueId: venueState.targetVenueId,
      rawUid,
      records,
    }),
  });
  const json = await res.json();
  if (!res.ok) {
    venueState.banner = { ok: false, text: `[HTTP ${res.status}] ${json.message}` };
    await fetchVenueWorkspace();
    return;
  }
  venueState.banner = {
    ok: true,
    text: `NFC Checked-in: ${json.member.name} (UID ${json.nfc.cardUidHex} via ${json.nfc.source})`,
  };
  await fetchVenueWorkspace();
}

export async function dispatchRoundScore(payload: RoundMutationPayload) {
  venueState.banner = null;
  const net = payload.deltas.reduce((a, b) => a + b, 0);
  if (net !== 0) {
    venueState.banner = { ok: false, text: `Client invariant check: round deltas must sum to 0 (got ${net}).` };
    return;
  }

  const mutationId = `mut-${Date.now()}-${seqCounter}`;
  const seq = seqCounter++;
  const now = Date.now();

  if (!venueState.networkOnline) {
    outbox.enqueue(mutationId, `table:${payload.tableId}`, seq, payload, now);
    refreshOutboxSnapshot();
    venueState.banner = {
      ok: true,
      text: `Offline Wi-Fi mode: queued ${mutationId} (#${seq}) locally in OfflineOutboxQueue.`,
    };
    return;
  }

  const res = await fetch('/api/tables/round', {
    method: 'POST',
    headers: getActorHeaders(),
    body: JSON.stringify({
      venueId: venueState.targetVenueId,
      mutationId,
      ...payload,
    }),
  });
  const json = await res.json();
  if (!res.ok) {
    venueState.banner = { ok: false, text: `[HTTP ${res.status}] ${json.message}` };
    await fetchVenueWorkspace();
    return;
  }
  venueState.banner = {
    ok: true,
    text: `Table ${payload.tableId} advanced to Round ${json.session.roundNumber} (dealer rotated cleanly).`,
  };
  await fetchVenueWorkspace();
}

export async function flushOfflineOutbox(simulateFailureOnce = false) {
  if (!venueState.networkOnline) {
    venueState.banner = { ok: false, text: 'Cannot flush while Venue Wi-Fi toggle is Offline.' };
    return;
  }

  const now = Date.now();
  const batch = outbox.getDispatchableHeadPerScope(now);
  if (batch.length === 0) {
    venueState.banner = { ok: true, text: 'No dispatchable offline head mutations ready right now (empty or waiting backoff).' };
    refreshOutboxSnapshot();
    return;
  }

  let synced = 0;
  for (const item of batch) {
    if (simulateFailureOnce && item.attempts === 0) {
      outbox.markAttemptFailed(item.mutationId, now);
      continue;
    }
    const res = await fetch('/api/tables/round', {
      method: 'POST',
      headers: getActorHeaders(),
      body: JSON.stringify({
        venueId: venueState.targetVenueId,
        mutationId: item.mutationId,
        ...item.payload,
      }),
    });
    if (res.ok) {
      outbox.markSynced(item.mutationId);
      synced++;
    } else {
      outbox.markAttemptFailed(item.mutationId, now);
    }
  }

  refreshOutboxSnapshot();
  await fetchVenueWorkspace();
  venueState.banner = {
    ok: synced > 0,
    text: simulateFailureOnce
      ? 'Simulated transient failure -> triggered exponential backoff without breaking FIFO causal order.'
      : `Replayed ${synced} outbox mutation(s) idempotently to server.`,
  };
}

export async function testPermissionGuard(permission: VenuePermission, overrideVenueId?: string) {
  venueState.banner = null;
  const targetVenue = overrideVenueId || venueState.targetVenueId;
  const res = await fetch('/api/rbac/check', {
    method: 'POST',
    headers: { ...getActorHeaders(), 'x-target-venue': targetVenue },
    body: JSON.stringify({ permission, venueId: targetVenue }),
  });
  const json = await res.json();
  venueState.banner = {
    ok: res.ok,
    text: `[HTTP ${res.status}] ${json.decision?.reason || `${permission} ALLOWED for ${venueState.activeRole} at ${targetVenue}`}`,
  };
  await fetchVenueWorkspace();
}

export const useVenueReadonly = () => readonly(venueState);
