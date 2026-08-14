export const schemaSql = `
CREATE TABLE IF NOT EXISTS events (
  sequence INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  task_room_id TEXT NOT NULL,
  type TEXT NOT NULL,
  actor_type TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  correlation_id TEXT,
  causation_id TEXT,
  visibility TEXT NOT NULL,
  payload_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_events_task_room_sequence
ON events(task_room_id, sequence);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  task_room_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  sender_type TEXT NOT NULL,
  sender_id TEXT NOT NULL,
  role_id TEXT,
  intent TEXT,
  content_markdown TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_messages_task_room_created
ON messages(task_room_id, created_at);

CREATE TABLE IF NOT EXISTS task_rooms (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  goal TEXT NOT NULL,
  template_id TEXT NOT NULL,
  status TEXT NOT NULL,
  workspace_path TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_task_rooms_updated
ON task_rooms(updated_at DESC);

CREATE TABLE IF NOT EXISTS approvals (
  id TEXT PRIMARY KEY,
  task_room_id TEXT NOT NULL,
  request_event_id TEXT NOT NULL,
  status TEXT NOT NULL,
  risk_level TEXT NOT NULL,
  title TEXT NOT NULL,
  requested_action_json TEXT NOT NULL,
  resolved_by TEXT,
  resolved_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_approvals_task_room_status
ON approvals(task_room_id, status);


CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY,
  task_room_id TEXT NOT NULL,
  adapter_id TEXT NOT NULL,
  role_id TEXT NOT NULL,
  display_name TEXT NOT NULL,
  status TEXT NOT NULL,
  worktree_path TEXT,
  pty_session_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_agents_task_room
ON agents(task_room_id);

CREATE TABLE IF NOT EXISTS pty_sessions (
  id TEXT PRIMARY KEY,
  task_room_id TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  adapter_id TEXT NOT NULL,
  command_json TEXT NOT NULL,
  cwd TEXT NOT NULL,
  status TEXT NOT NULL,
  started_at TEXT NOT NULL,
  stopped_at TEXT,
  last_output_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_pty_sessions_task_room_agent
ON pty_sessions(task_room_id, agent_id);
CREATE TABLE IF NOT EXISTS artifacts (
  id TEXT PRIMARY KEY,
  task_room_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  path TEXT NOT NULL,
  source_event_id TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_artifacts_task_room_created
ON artifacts(task_room_id, created_at);

CREATE TABLE IF NOT EXISTS worktree_snapshots (
  id TEXT PRIMARY KEY,
  task_room_id TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  path TEXT NOT NULL,
  git_base_ref TEXT NOT NULL,
  diff_stat_json TEXT NOT NULL,
  last_scan_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_worktree_snapshots_task_room_agent
ON worktree_snapshots(task_room_id, agent_id);
`
