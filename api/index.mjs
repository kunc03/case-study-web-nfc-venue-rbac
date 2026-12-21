// server/app.ts
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";

// src/rbacMatrix.ts
var ALL_VENUE_PERMISSIONS = [
  "venue.settings.read",
  "venue.settings.write",
  "venue.staff.read",
  "venue.staff.manage",
  "venue.billing.read",
  "venue.billing.manage",
  "member.directory.read",
  "member.profile.create",
  "member.profile.update",
  "member.nfc.bind",
  "member.nfc.revoke",
  "checkin.session.open",
  "checkin.session.close",
  "checkin.nfc.tap",
  "checkin.manual.override",
  "table.layout.read",
  "table.seat.assign",
  "table.seat.swap",
  "table.round.advance",
  "score.round.submit",
  "score.round.void",
  "score.adjustment.apply",
  "leaderboard.public.read",
  "leaderboard.publish",
  "audit.log.read",
  "audit.export.csv",
  "offline.outbox.force_purge"
];
var ROLE_PERMISSION_MATRIX = {
  owner: ALL_VENUE_PERMISSIONS,
  manager: [
    "venue.settings.read",
    "venue.settings.write",
    "venue.staff.read",
    "venue.staff.manage",
    "venue.billing.read",
    "member.directory.read",
    "member.profile.create",
    "member.profile.update",
    "member.nfc.bind",
    "member.nfc.revoke",
    "checkin.session.open",
    "checkin.session.close",
    "checkin.nfc.tap",
    "checkin.manual.override",
    "table.layout.read",
    "table.seat.assign",
    "table.seat.swap",
    "table.round.advance",
    "score.round.submit",
    "score.round.void",
    "score.adjustment.apply",
    "leaderboard.public.read",
    "leaderboard.publish",
    "audit.log.read",
    "audit.export.csv"
  ],
  floor_staff: [
    "member.directory.read",
    "member.profile.create",
    "member.nfc.bind",
    "checkin.session.open",
    "checkin.session.close",
    "checkin.nfc.tap",
    "table.layout.read",
    "table.seat.assign",
    "table.seat.swap",
    "leaderboard.public.read"
  ],
  scorekeeper: [
    "member.directory.read",
    "table.layout.read",
    "table.round.advance",
    "score.round.submit",
    "score.round.void",
    "leaderboard.public.read"
  ],
  cashier: [
    "venue.billing.read",
    "venue.billing.manage",
    "member.directory.read",
    "checkin.session.open",
    "checkin.session.close",
    "leaderboard.public.read"
  ],
  player_guest: ["leaderboard.public.read"]
};
function getRolePermissions(role) {
  return new Set(ROLE_PERMISSION_MATRIX[role]);
}
function authorizeAction(actor, permission, context) {
  const isPublicRead = permission === "leaderboard.public.read";
  if (!isPublicRead && !actor.assignedVenueIds.includes(context.venueId)) {
    return {
      allowed: false,
      permission,
      reason: `Actor "${actor.userId}" is not assigned to venue "${context.venueId}"`
    };
  }
  const allowedSet = getRolePermissions(actor.role);
  if (!allowedSet.has(permission)) {
    return {
      allowed: false,
      permission,
      reason: `Role "${actor.role}" lacks permission "${permission}"`
    };
  }
  return {
    allowed: true,
    permission
  };
}

// src/tableRotationEngine.ts
var SEAT_WINDS = ["east", "south", "west", "north"];
function parseNfcCheckInPayload(rawUid, records = []) {
  const cleanedUid = rawUid.replace(/[^a-fA-F0-9]/g, "").toUpperCase();
  if (cleanedUid.length < 8 || cleanedUid.length % 2 !== 0) {
    throw new Error("Invalid NFC card UID format");
  }
  const cardUidHex = cleanedUid.match(/.{2}/g).join(":");
  for (const record of records) {
    if (record.recordType === "text" && record.payload.startsWith("member:")) {
      const memberTagId = record.payload.slice("member:".length).trim();
      if (memberTagId) {
        return { cardUidHex, memberTagId, source: "ndef_record" };
      }
    }
    if (record.recordType === "url") {
      const match = /\/m\/([A-Za-z0-9_-]+)$/.exec(record.payload.trim());
      if (match?.[1]) {
        return { cardUidHex, memberTagId: match[1], source: "ndef_record" };
      }
    }
  }
  return {
    cardUidHex,
    memberTagId: null,
    source: "uid_only"
  };
}
function createTableSession(tableId, venueId, players, initialPoints = 25e3) {
  if (players.length !== 4) {
    throw new Error("Table session requires exactly 4 seated players");
  }
  const uniqueMembers = new Set(players.map((p) => p.memberId));
  if (uniqueMembers.size !== 4) {
    throw new Error("Duplicate memberId in table seating");
  }
  const seats = players.map((player, index) => ({
    memberId: player.memberId,
    cardUidHex: player.cardUidHex,
    seatWind: SEAT_WINDS[index],
    points: initialPoints
  }));
  return {
    tableId,
    venueId,
    roundNumber: 1,
    dealerIndex: 0,
    seats
  };
}
function submitZeroSumRound(session, deltas, rotateDealer) {
  const netSum = deltas.reduce((sum, d) => sum + d, 0);
  if (netSum !== 0) {
    throw new Error(`Zero-sum invariant violated: round deltas sum to ${netSum}`);
  }
  const nextDealerIndex = rotateDealer ? (session.dealerIndex + 1) % 4 : session.dealerIndex;
  const nextSeats = session.seats.map((seat, idx) => {
    const rotatedWindIndex = (idx - nextDealerIndex + 4) % 4;
    return {
      ...seat,
      points: seat.points + deltas[idx],
      seatWind: SEAT_WINDS[rotatedWindIndex]
    };
  });
  return {
    ...session,
    roundNumber: session.roundNumber + 1,
    dealerIndex: nextDealerIndex,
    seats: nextSeats
  };
}

// server/seed/jadetileSeed.ts
function createSeedJadeTileDb(nowMs = Date.now()) {
  const members = [
    { memberId: "MEM-101", name: "Kenji Takahashi", cardUidHex: "04:A1:2B:C3:D4", tier: "Gold", checkedIn: true, totalPoints: 33e3, sessionsPlayed: 4 },
    { memberId: "MEM-102", name: "Yuki Sato", cardUidHex: "04:B2:3C:4D:5E", tier: "Silver", checkedIn: true, totalPoints: 29500, sessionsPlayed: 3 },
    { memberId: "MEM-103", name: "Hana Kobayashi", cardUidHex: "04:C3:4D:5E:6F", tier: "Gold", checkedIn: true, totalPoints: 26200, sessionsPlayed: 4 },
    { memberId: "MEM-104", name: "Ren Suzuki", cardUidHex: "04:D4:5E:6F:7A", tier: "Bronze", checkedIn: true, totalPoints: 21300, sessionsPlayed: 2 },
    { memberId: "MEM-105", name: "Aoi Tanaka", cardUidHex: "04:E5:6F:7A:8B", tier: "Guest", checkedIn: false, totalPoints: 25e3, sessionsPlayed: 1 }
  ];
  const t1 = createTableSession(
    "TBL-01",
    "venue-shibuya",
    members.slice(0, 4).map((m) => ({ memberId: m.memberId, cardUidHex: m.cardUidHex })),
    25e3
  );
  return {
    tables: [t1],
    members,
    processedMutationIds: [],
    auditLogs: [
      {
        id: "aud-init-1",
        actorRole: "owner",
        action: "venue.session.bootstrap",
        allowed: true,
        detail: "Initialized Shibuya Riichi Lounge (venue-shibuya) with TBL-01 and 27-permission RBAC policy.",
        atIso: new Date(nowMs - 6e4).toISOString()
      }
    ]
  };
}

// server/store/jadetileStore.ts
var StoreHttpError = class extends Error {
  statusCode;
  code;
  constructor(statusCode, message, code = "ERR_JADETILE") {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
};
var _db = null;
function getJadeTileDb() {
  if (!_db) {
    _db = createSeedJadeTileDb();
  }
  return _db;
}
function recordAudit(actorRole, action, allowed, detail) {
  const db = getJadeTileDb();
  db.auditLogs.unshift({
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 1e3)}`,
    actorRole,
    action,
    allowed,
    detail,
    atIso: (/* @__PURE__ */ new Date()).toISOString()
  });
  if (db.auditLogs.length > 40) {
    db.auditLogs.length = 40;
  }
}
function evaluateActorPermission(actor, permission, venueId) {
  const decision = authorizeAction(actor, permission, { venueId });
  if (!decision.allowed) {
    recordAudit(actor.role, permission, false, decision.reason || "Permission denied");
    throw new StoreHttpError(403, decision.reason || "Forbidden by 27-permission RBAC", "ERR_RBAC_FORBIDDEN");
  }
  return decision;
}
function getWorkspaceState(venueId = "venue-shibuya") {
  const db = getJadeTileDb();
  const leaderboard = [...db.members].sort((a, b) => b.totalPoints - a.totalPoints).map(({ memberId, name, totalPoints, sessionsPlayed }) => ({
    memberId,
    name,
    totalPoints,
    sessionsPlayed
  }));
  return {
    venueId,
    tables: db.tables.filter((t) => t.venueId === venueId),
    members: db.members,
    leaderboard,
    auditLogs: db.auditLogs.slice(0, 20)
  };
}
function processNfcCheckIn(actor, input) {
  evaluateActorPermission(actor, "checkin.nfc.tap", input.venueId);
  let nfc;
  try {
    nfc = parseNfcCheckInPayload(input.rawUid, input.records || []);
  } catch (err) {
    throw new StoreHttpError(400, err?.message || "Malformed NFC UID", "ERR_NFC_UID");
  }
  const db = getJadeTileDb();
  let member = db.members.find((m) => nfc.memberTagId && m.memberId === nfc.memberTagId || m.cardUidHex === nfc.cardUidHex);
  if (!member) {
    member = {
      memberId: nfc.memberTagId || `MEM-${db.members.length + 101}`,
      name: `Walk-In Tag (${nfc.cardUidHex.slice(0, 8)})`,
      cardUidHex: nfc.cardUidHex,
      tier: "Guest",
      checkedIn: true,
      totalPoints: 25e3,
      sessionsPlayed: 0
    };
    db.members.push(member);
  } else {
    member.checkedIn = true;
    member.cardUidHex = nfc.cardUidHex;
  }
  recordAudit(
    actor.role,
    "checkin.nfc.tap",
    true,
    `NFC check-in succeeded for ${member.memberId} (${nfc.cardUidHex}) via ${nfc.source}.`
  );
  return { nfc, member };
}
function commitZeroSumTableRound(actor, input) {
  evaluateActorPermission(actor, "score.round.submit", input.venueId);
  const db = getJadeTileDb();
  const idx = db.tables.findIndex((t) => t.tableId === input.tableId && t.venueId === input.venueId);
  if (idx === -1) {
    throw new StoreHttpError(404, `Table ${input.tableId} not found in venue ${input.venueId}`, "ERR_TABLE_NOT_FOUND");
  }
  if (input.mutationId && db.processedMutationIds.includes(input.mutationId)) {
    return { idempotentReplay: true, session: db.tables[idx] };
  }
  let updated;
  try {
    updated = submitZeroSumRound(db.tables[idx], input.deltas, input.rotateDealer);
  } catch (err) {
    throw new StoreHttpError(400, err?.message || "Zero-sum check failed", "ERR_ZERO_SUM");
  }
  db.tables[idx] = updated;
  if (input.mutationId) {
    db.processedMutationIds.push(input.mutationId);
  }
  updated.seats.forEach((seat, seatIdx) => {
    const m = db.members.find((row) => row.memberId === seat.memberId);
    if (m) {
      m.totalPoints += input.deltas[seatIdx];
      m.sessionsPlayed += 1;
    }
  });
  recordAudit(
    actor.role,
    "score.round.submit",
    true,
    `${input.tableId} committed Round ${updated.roundNumber - 1} deltas ${JSON.stringify(input.deltas)} (mutation=${input.mutationId || "direct"}).`
  );
  return { idempotentReplay: false, session: updated };
}
function exportAuditCsvWithGuard(actor, venueId) {
  evaluateActorPermission(actor, "audit.export.csv", venueId);
  const db = getJadeTileDb();
  const lines = [
    "id,actorRole,action,allowed,detail,atIso",
    ...db.auditLogs.map(
      (a) => [a.id, a.actorRole, a.action, String(a.allowed), a.detail, a.atIso].map((v) => `"${v.replace(/"/g, '""')}"`).join(",")
    )
  ];
  return lines.join("\n");
}

// server/app.ts
var DIST_DIR = resolve(process.cwd(), "dist");
var MIME_MAP = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
  ".json": "application/json; charset=utf-8"
};
function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  });
  res.end(JSON.stringify(data));
}
async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw);
}
function parseActorFromRequest(req, url) {
  const role = req.headers["x-actor-role"] || url.searchParams.get("role") || "owner";
  const userId = String(req.headers["x-actor-user"] || `actor-${role}`);
  const venuesRaw = String(req.headers["x-assigned-venues"] || url.searchParams.get("venues") || "venue-shibuya");
  return {
    userId,
    role,
    assignedVenueIds: venuesRaw.split(",").map((s) => s.trim()).filter(Boolean)
  };
}
function serveStaticAsset(pathname, res) {
  if (!existsSync(DIST_DIR)) return false;
  const normalized = pathname === "/" ? "/index.html" : pathname;
  const candidate = resolve(join(DIST_DIR, normalized.replace(/^\/+/, "")));
  if (!candidate.startsWith(DIST_DIR)) return false;
  const target = existsSync(candidate) && statSync(candidate).isFile() ? candidate : join(DIST_DIR, "index.html");
  if (!existsSync(target)) return false;
  const mime = MIME_MAP[extname(target)] || "application/octet-stream";
  res.writeHead(200, { "content-type": mime });
  res.end(readFileSync(target));
  return true;
}
async function handleJadeTileRequest(req, res) {
  const method = (req.method || "GET").toUpperCase();
  const url = new URL(req.url || "/", "http://127.0.0.1");
  const rewrittenPath = url.searchParams.get("__kb_path");
  const pathname = rewrittenPath !== null ? `/api/${rewrittenPath.replace(/^\/+/, "")}` : url.pathname;
  const actor = parseActorFromRequest(req, url);
  try {
    if (method === "GET" && pathname === "/api/health") {
      return sendJson(res, 200, {
        status: "ok",
        service: "jadetile-club-dummy-backend",
        permissionsCount: 27,
        mode: "synthetic-in-memory",
        timestamp: (/* @__PURE__ */ new Date()).toISOString()
      });
    }
    if (method === "GET" && pathname === "/api/venue/workspace") {
      const venueId = url.searchParams.get("venueId") || "venue-shibuya";
      return sendJson(res, 200, getWorkspaceState(venueId));
    }
    if (method === "POST" && pathname === "/api/checkin/nfc-tap") {
      const body = await readJsonBody(req);
      return sendJson(res, 200, processNfcCheckIn(actor, {
        venueId: body.venueId || "venue-shibuya",
        rawUid: String(body.rawUid || ""),
        records: body.records
      }));
    }
    if (method === "POST" && pathname === "/api/tables/round") {
      const body = await readJsonBody(req);
      return sendJson(res, 200, commitZeroSumTableRound(actor, {
        venueId: body.venueId || "venue-shibuya",
        mutationId: body.mutationId,
        tableId: String(body.tableId || "TBL-01"),
        deltas: body.deltas,
        rotateDealer: Boolean(body.rotateDealer)
      }));
    }
    if (method === "POST" && pathname === "/api/rbac/check") {
      const body = await readJsonBody(req);
      const decision = evaluateActorPermission(
        actor,
        body.permission || "leaderboard.public.read",
        body.venueId || "venue-shibuya"
      );
      return sendJson(res, 200, { decision });
    }
    if (method === "GET" && pathname === "/api/audit/export.csv") {
      const venueId = url.searchParams.get("venueId") || "venue-shibuya";
      const csv = exportAuditCsvWithGuard(actor, venueId);
      res.writeHead(200, {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": 'attachment; filename="jadetile-audit-log.csv"'
      });
      res.end(csv);
      return;
    }
    if (!pathname.startsWith("/api/") && serveStaticAsset(pathname, res)) {
      return;
    }
    return sendJson(res, 404, { error: "Not Found", path: pathname });
  } catch (err) {
    if (err instanceof StoreHttpError) {
      return sendJson(res, err.statusCode, { error: err.code, message: err.message });
    }
    return sendJson(res, 500, { error: "ERR_INTERNAL", message: err?.message || "Internal Server Error" });
  }
}

// server/vercel.ts
function handler(req, res) {
  return handleJadeTileRequest(req, res);
}
export {
  handler as default
};
