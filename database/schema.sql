-- JadeTile Club Suite (Synthetic Schema)
-- Web NFC venue check-in, 4-seat table rotation state, 27-permission RBAC & audit trail

CREATE TABLE IF NOT EXISTS venues (
  venue_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Asia/Tokyo'
);

CREATE TABLE IF NOT EXISTS venue_members (
  member_id TEXT PRIMARY KEY,
  venue_id TEXT NOT NULL REFERENCES venues(venue_id),
  display_name TEXT NOT NULL,
  nfc_uid_hex TEXT UNIQUE,
  checked_in BOOLEAN NOT NULL DEFAULT FALSE,
  total_points INT NOT NULL DEFAULT 25000,
  sessions_played INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS table_sessions (
  table_id TEXT PRIMARY KEY,
  venue_id TEXT NOT NULL REFERENCES venues(venue_id),
  round_number INT NOT NULL DEFAULT 1,
  dealer_index INT NOT NULL CHECK (dealer_index BETWEEN 0 AND 3),
  seats JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS processed_outbox_mutations (
  mutation_id TEXT PRIMARY KEY,
  table_id TEXT NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS venue_audit_logs (
  id TEXT PRIMARY KEY,
  actor_role TEXT NOT NULL,
  permission_key TEXT NOT NULL,
  allowed BOOLEAN NOT NULL,
  detail TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
