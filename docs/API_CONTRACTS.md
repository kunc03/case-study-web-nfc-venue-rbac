# API Contracts — JadeTile Club Suite Dummy Backend

All backend logic runs in memory via `server/app.ts` and validates requests against the shared 27-permission RBAC & scoring engines under `src/`.

## Actor Headers

Every mutating or guarded endpoint inspects:
- `x-actor-role`: `owner | manager | floor_staff | scorekeeper | cashier | player_guest`
- `x-assigned-venues`: comma-separated venue IDs (e.g. `venue-shibuya`)

## Endpoints

- `GET /api/venue/workspace?venueId=<id>` — Returns tables, venue members, public leaderboard standings, and recent audit logs.
- `POST /api/checkin/nfc-tap` — Requires `checkin.nfc.tap` (`403 ERR_RBAC_FORBIDDEN` otherwise). Normalizes UID & extracts NDEF member tag via `parseNfcCheckInPayload`.
- `POST /api/tables/round` — Requires `score.round.submit`. Enforces idempotent `mutationId` deduplication and strict zero-sum round invariants via `submitZeroSumRound` (`400 ERR_ZERO_SUM` on unbalanced vectors), rotating dealer wind when requested.
- `POST /api/rbac/check` — Evaluates any of the 27 permissions for `{ permission, venueId }` against `authorizeAction` (`403` when denied or outside assigned venue).
- `GET /api/audit/export.csv` — Requires `audit.export.csv`; downloads CSV audit log.
