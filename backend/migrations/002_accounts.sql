-- Every sign-in carries this number. Raising it signs the user out everywhere.
ALTER TABLE users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 1;

-- "viewer" and "operator" never differed in what they were allowed to do.
ALTER TABLE users ALTER COLUMN role SET DEFAULT 'user';
UPDATE users SET role = 'user' WHERE role <> 'demo';

-- Whoever signed up with a password never had to prove that the address is theirs.
UPDATE users SET is_verified = false WHERE google_id IS NULL AND role <> 'demo';

-- One-time links in emails. Only the hash of a link's secret is stored, so a copy
-- of the database does not open any account.
CREATE TABLE email_links (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('verify-email', 'reset-password')),
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX email_links_user_idx ON email_links (user_id);
