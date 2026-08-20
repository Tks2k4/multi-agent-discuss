# Adapter Runtime Local Setup

This guide covers the Phase 2 local adapter runtime: listing adapters, starting PTY-backed sessions, sending follow-up input, stopping sessions, and understanding what the UI shows.

## Start The App

```bash
npm install
npm run dev
npm run dev:web
```

The backend listens on `http://127.0.0.1:3020`. The web UI listens on `http://127.0.0.1:5173` and proxies `/api` and `/events` to the backend.

## Discover Adapters

```bash
curl http://127.0.0.1:3020/api/agents/adapters
```

The response contains each adapter's `id`, `displayName`, `kind`, `maturity`, `availability`, `capabilities`, and optional `defaultCommand`.

Codex CLI discovery checks for `codex.exe` and `codex`. Claude Code discovery checks for `claude.exe` and `claude`. GLM CLI discovery checks for `glm.exe` and `glm`. Put the desired executable on `PATH` before starting the backend if you want it to appear as `installed`.

The Generic PTY adapter is always `configured`, but it has no default command. Provide a command override when starting a session.

The `cli-once` adapter is also `configured` and requires a command override. It is meant for one-shot commands that produce an `<agent-message>` and exit; it does not support interactive follow-up.

The `harness-agent` adapter is a cloud API bridge. It appears as `configured` when `HARNESS_API_URL` is set, otherwise `unsupported`. Set these environment variables before starting the backend:

```bash
export HARNESS_API_URL="https://api.example.com/v1"
export HARNESS_API_KEY="your-key"       # optional
export HARNESS_MODEL="your-model"       # optional
```

The bridge sends OpenAI-compatible `POST {HARNESS_API_URL}/chat/completions` requests with `{ messages, model? }` and an optional `Authorization: Bearer <key>` header. The response can use `choices[0].message.content`, `content`, `output_text`, or `response`; the bridge wraps the text in an `<agent-message>` block so it appears in the room timeline.

The `cursor-agent` editor bridge uses the same pattern with `EDITOR_BRIDGE_URL`, `EDITOR_BRIDGE_API_KEY`, and `EDITOR_BRIDGE_MODEL`.

When a PTY agent prints a common approval prompt (for example `Allow? [y/N]`), the server creates a pending approval. Approving it writes `y` to the agent; rejecting writes `n`. This interception is experimental and pattern-based.

## Start A Session

From the web UI, open a task room, choose an adapter preset, choose a role, optionally enter a command, and press `Start`.

The equivalent API shape is:

```http
POST /api/task-rooms/:id/agents/start
Content-Type: application/json

{
  "adapterId": "generic-pty",
  "roleId": "reviewer",
  "command": "node",
  "args": ["scripts/fake-agent.js"],
  "cwd": "E:/muti-agent"
}
```

For `codex-cli` or `claude-cli`, `command` can be omitted when `defaultCommand` is present. For `generic-pty`, `command` is required.

The response includes `status`, `session`, and emitted lifecycle `events`.

## List And Inspect Sessions

```http
GET /api/task-rooms/:id/sessions
GET /api/task-rooms/:id/sessions/:sessionId
```

A session record includes `id`, `taskRoomId`, `agentId`, `adapterId`, `command`, `args`, `cwd`, `status`, `startedAt`, `updatedAt`, and optional exit details.

## Send Follow-Up Input

```http
POST /api/task-rooms/:id/sessions/:sessionId/input
Content-Type: application/json

{
  "content": "Continue with the review."
}
```

The session manager formats the input through the adapter, writes it to the PTY, records a `message.user` event, and returns the current session state.

## Stop A Session

```http
POST /api/task-rooms/:id/sessions/:sessionId/stop
```

The server kills the PTY process, updates runtime state, and emits `agent.stopped`. If the process exits on its own, exit handling also updates the session status.

## Worktree & Diff Review

Worktree APIs let code-writing agents work in isolated git worktrees and let you review/merge changes under approval.

```http
POST /api/task-rooms/:id/worktrees
{ "agentId": "agent_1", "baseRef": "HEAD" }

POST /api/task-rooms/:id/worktrees/:agentId/diff
GET  /api/task-rooms/:id/worktrees/:agentId/diff

POST /api/task-rooms/:id/worktrees/:agentId/merge
POST /api/task-rooms/:id/worktrees/:agentId/discard
```

- `POST .../diff` scans the worktree, writes a patch under `.multi-agent/tasks/<task-id>/patches/<agent-id>.patch`, and emits `worktree.diff_updated` + `worktree.patch_created` events.
- `POST .../merge` creates a high-risk approval request. After the user approves it in the UI, the server applies the patch to the main workspace and emits `worktree.merged`.
- `POST .../discard` resets the worktree and emits `worktree.discarded`.

## Public Message Format

PTY output is always stored as debug `pty.output`. To publish a message into the room timeline, the CLI agent should emit:

```xml
<agent-message intent="result">Finished the review.</agent-message>
```

The parser promotes that block to a public `message.agent` event. Ordinary terminal text remains in terminal/debug output.

## Safety Expectations

For code tasks, choose a worktree path or isolated project directory before launching real coding agents. Phase 2 does not implement full command interception, network sandboxing, or filesystem policy enforcement. Treat visible PTY logs and persisted lifecycle events as auditability, not as prevention.
