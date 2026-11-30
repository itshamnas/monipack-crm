-- Public sponsorship requests: event organisers ask Monipack for a sponsorship through a public form
CREATE TABLE IF NOT EXISTS sponsorship_requests (
  id SERIAL PRIMARY KEY,
  ref VARCHAR(20) NOT NULL UNIQUE,
  title VARCHAR(200) NOT NULL,
  description TEXT DEFAULT '',
  starts_at TIMESTAMPTZ, ends_at TIMESTAMPTZ,
  venue VARCHAR(200) DEFAULT '', map_url VARCHAR(600) DEFAULT '',
  audience VARCHAR(120) DEFAULT '',
  amount NUMERIC(12,3) NOT NULL DEFAULT 0,
  offer TEXT DEFAULT '',
  coordinator_name VARCHAR(120) NOT NULL,
  phone VARCHAR(40) NOT NULL,
  email VARCHAR(200) DEFAULT '',
  photo_keys JSONB NOT NULL DEFAULT '[]',
  status VARCHAR(12) NOT NULL DEFAULT 'new' CHECK (status IN ('new','approved','rejected')),
  admin_note TEXT DEFAULT '',
  approved_amount NUMERIC(12,3),
  event_id INT REFERENCES sponsorship_events(id) ON DELETE SET NULL,
  decided_by INT REFERENCES users(id) ON DELETE SET NULL,
  decided_at TIMESTAMPTZ,
  ip VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sp_requests_status ON sponsorship_requests (status, created_at DESC);
