CREATE TABLE IF NOT EXISTS identity.sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid (),
    user_id UUID NOT NULL REFERENCES identity.users (id) ON DELETE CASCADE,
    user_agent TEXT,
    ip_address VARCHAR(45),
    last_used_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_active ON identity.sessions (user_id)
WHERE
    revoked_at IS NULL;

ALTER TABLE identity.refresh_tokens
ADD COLUMN IF NOT EXISTS session_id UUID REFERENCES identity.sessions (id) ON DELETE CASCADE,
ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS idx_refresh_tokens_token_hash ON identity.refresh_tokens (token_hash);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_session_id ON identity.refresh_tokens (session_id);