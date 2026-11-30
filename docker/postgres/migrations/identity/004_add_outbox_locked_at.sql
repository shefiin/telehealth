ALTER TABLE identity.outbox
ADD COLUMN IF NOT EXISTS locked_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_outbox_stuck_processing ON identity.outbox (locked_at)
WHERE
    status = 'PROCESSING';