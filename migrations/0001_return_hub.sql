CREATE TABLE IF NOT EXISTS return_hub_state (
  session_id TEXT PRIMARY KEY NOT NULL CHECK (length(session_id) = 36),
  submission_id TEXT NOT NULL CHECK (length(submission_id) = 36),
  status TEXT NOT NULL CHECK (status = 'awaiting_validation'),
  updated_at TEXT NOT NULL
);
