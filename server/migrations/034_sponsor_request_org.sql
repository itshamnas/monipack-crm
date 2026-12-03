-- Optional organising entity on public sponsorship requests: company or institution name and its Commercial Registration (CR) number
ALTER TABLE sponsorship_requests ADD COLUMN IF NOT EXISTS organisation VARCHAR(200) NOT NULL DEFAULT '';
ALTER TABLE sponsorship_requests ADD COLUMN IF NOT EXISTS cr_number VARCHAR(20) NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_sp_requests_cr ON sponsorship_requests (cr_number) WHERE cr_number <> '';
