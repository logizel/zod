-- Neon (Postgres) schema for the Zod hot collections.
-- Mirrors the PocketBase collections (pb_migrations + packages/db-hot/src/schema.ts)
-- and the index notes (INDEX_NOTES). Column names match the zod row schemas.

CREATE TABLE IF NOT EXISTS opportunities (
  id text PRIMARY KEY,
  fingerprint_hash text NOT NULL,
  url_hash text NOT NULL,
  pipeline text NOT NULL,
  bucket_channel text NOT NULL,
  status text NOT NULL,
  title text NOT NULL,
  organizer text NOT NULL,
  links jsonb NOT NULL DEFAULT '{}',
  deadlines jsonb NOT NULL DEFAULT '{}',
  prize_cash_inr double precision,
  prize_text text NOT NULL DEFAULT '',
  end_date timestamp,
  reminders jsonb NOT NULL DEFAULT '[]',
  bookmark boolean NOT NULL DEFAULT false,
  audit_summary text NOT NULL DEFAULT '',
  description_raw text NOT NULL DEFAULT '',
  experience_span text,
  stack_tags jsonb NOT NULL DEFAULT '[]',
  eligibility_summary text NOT NULL DEFAULT '',
  shipping_verified boolean,
  card_required boolean,
  claim_steps jsonb NOT NULL DEFAULT '[]',
  registration_links jsonb NOT NULL DEFAULT '[]',
  possible_dupe_of text NOT NULL DEFAULT '',
  discord_message_id text NOT NULL DEFAULT '',
  created timestamp NOT NULL DEFAULT now(),
  updated timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_opportunities_url_hash ON opportunities (url_hash);
CREATE INDEX IF NOT EXISTS idx_opportunities_status ON opportunities (status);
CREATE INDEX IF NOT EXISTS idx_opportunities_end_date ON opportunities (end_date);
CREATE INDEX IF NOT EXISTS idx_opportunities_pipeline_status ON opportunities (pipeline, status);
CREATE UNIQUE INDEX IF NOT EXISTS idx_opportunities_fingerprint_hash ON opportunities (fingerprint_hash);

CREATE TABLE IF NOT EXISTS agent_telemetry (
  id text PRIMARY KEY,
  slot text NOT NULL,
  provider text NOT NULL,
  model text NOT NULL,
  step text NOT NULL,
  url text NOT NULL DEFAULT '',
  status text NOT NULL,
  duration_ms double precision,
  detail text NOT NULL DEFAULT '',
  created timestamp NOT NULL DEFAULT now(),
  updated timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_agent_telemetry_created ON agent_telemetry (created);
CREATE INDEX IF NOT EXISTS idx_agent_telemetry_slot_created ON agent_telemetry (slot, created);

CREATE TABLE IF NOT EXISTS machine_events (
  id text PRIMARY KEY,
  trace_id text NOT NULL DEFAULT '',
  agent text NOT NULL,
  pipeline text NOT NULL DEFAULT '',
  event_type text NOT NULL,
  tool text NOT NULL,
  provider text NOT NULL DEFAULT '',
  model text NOT NULL DEFAULT '',
  step text NOT NULL DEFAULT '',
  status text NOT NULL,
  duration_ms double precision,
  url text NOT NULL DEFAULT '',
  input_summary text NOT NULL DEFAULT '',
  output_summary text NOT NULL DEFAULT '',
  detail text NOT NULL DEFAULT '',
  baton_to text NOT NULL DEFAULT '',
  meta jsonb NOT NULL DEFAULT '{}',
  created timestamp NOT NULL DEFAULT now(),
  updated timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_machine_events_created ON machine_events (created);
CREATE INDEX IF NOT EXISTS idx_machine_events_agent_created ON machine_events (agent, created);
CREATE INDEX IF NOT EXISTS idx_machine_events_event_type_created ON machine_events (event_type, created);
CREATE INDEX IF NOT EXISTS idx_machine_events_trace_id_created ON machine_events (trace_id, created);

CREATE TABLE IF NOT EXISTS task_scratchpad (
  id text PRIMARY KEY,
  candidate_url text NOT NULL UNIQUE,
  step_position text NOT NULL,
  pipeline text NOT NULL DEFAULT 'events',
  candidate_title text NOT NULL DEFAULT '',
  partial_buffer text NOT NULL DEFAULT '',
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  created timestamp NOT NULL DEFAULT now(),
  updated timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_task_scratchpad_step_position ON task_scratchpad (step_position);

CREATE TABLE IF NOT EXISTS tombstone_ledger (
  id text PRIMARY KEY,
  url_hash text NOT NULL UNIQUE,
  fingerprint text NOT NULL,
  terminal_status text NOT NULL,
  source text NOT NULL DEFAULT '',
  decided_at timestamp NOT NULL,
  created timestamp NOT NULL DEFAULT now(),
  updated timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_tombstone_ledger_fingerprint ON tombstone_ledger (fingerprint);

CREATE TABLE IF NOT EXISTS taste_rules (
  id text PRIMARY KEY,
  kind text NOT NULL,
  rule text NOT NULL,
  weight double precision NOT NULL DEFAULT 1.0,
  source text NOT NULL DEFAULT '',
  created_at timestamp NOT NULL DEFAULT now(),
  created timestamp NOT NULL DEFAULT now(),
  updated timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_taste_rules_kind ON taste_rules (kind);
CREATE UNIQUE INDEX IF NOT EXISTS idx_taste_rules_kind_rule ON taste_rules (kind, rule);

CREATE TABLE IF NOT EXISTS discord_inbox (
  id text PRIMARY KEY,
  message_id text NOT NULL UNIQUE,
  source_channel_id text NOT NULL,
  source_server text NOT NULL DEFAULT '',
  source_channel_name text NOT NULL DEFAULT '',
  guild_id text NOT NULL DEFAULT '',
  message_url text NOT NULL DEFAULT '',
  content text NOT NULL DEFAULT '',
  embed_json jsonb NOT NULL DEFAULT '[]',
  links jsonb NOT NULL DEFAULT '[]',
  images jsonb NOT NULL DEFAULT '[]',
  dedup_key text NOT NULL DEFAULT '',
  status text NOT NULL,
  pipeline text NOT NULL DEFAULT '',
  target_channel text NOT NULL DEFAULT '',
  classification jsonb NOT NULL DEFAULT '{}',
  posted_message_id text NOT NULL DEFAULT '',
  attempts integer NOT NULL DEFAULT 0,
  last_error text NOT NULL DEFAULT '',
  created timestamp NOT NULL DEFAULT now(),
  updated timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_discord_inbox_status_created ON discord_inbox (status, created);
CREATE INDEX IF NOT EXISTS idx_discord_inbox_dedup_key ON discord_inbox (dedup_key);
