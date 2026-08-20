# Adapter Development Guide

Adapters expose an agent system through a common platform interface. Phase 2 supports persistent PTY-based CLI agents and documents future bridge/API adapters without pretending they are runnable.

## Runtime Contract

Every runnable adapter implements `AgentAdapter`, which extends `AgentAdapterDescriptor`.

A descriptor must define:

- `id`: stable API identifier, for example `codex-cli`.
- `displayName`: user-facing label shown in the task room runtime panel.
- `kind`: one of `pty-cli`, `cli-once`, `local-api`, `editor-bridge`, or `cloud-api`.
- `maturity`: `mvp`, `experimental`, or `planned`.
- `availability`: `installed`, `configured`, `planned`, or `unsupported`.
- `capabilities`: explicit feature flags used by the UI and docs.
- `defaultCommand`: optional `{ command, args }` discovered by the registry.

A runnable adapter must also implement:

- `buildInitialPrompt(context)`: creates the launch prompt from a role prompt and task goal.
- `formatUserInput(input)`: formats follow-up input for the live session.
- `parseOutput(context)`: turns raw process output into persisted events.

For PTY agents, the platform starts the command, writes the initial prompt, records raw `pty.output`, and promotes structured `<agent-message>` blocks into public `message.agent` events.

## Availability States

Use these states consistently in docs and API responses:

- `installed`: the platform discovered a local runnable command. Phase 2 discovers `codex.exe`/`codex` and `claude.exe`/`claude`.
- `configured`: the adapter is runnable after the user supplies required launch information. `generic-pty` is configured this way because it depends on a command override.
- `planned`: the integration shape is documented, but there is no runnable adapter yet.
- `unsupported`: a runnable adapter exists in code, but the required local command is not discoverable right now.

`unsupported` is not the same as `planned`: Codex CLI and Claude Code can become `installed` on a machine with their commands on `PATH`; GLM, Cursor-style, and Harness-style entries need implementation work before they can run.

## Capability Flags

Adapters should be honest about capability limits:

- `supportsInteractiveSession`: whether the adapter can keep a long-lived conversation session.
- `supportsResume`: whether the platform can reattach to a previous agent session after restart.
- `supportsStructuredOutput`: whether the adapter has a supported public-message extraction path.
- `supportsFileEditing`: whether the agent can edit files in its workspace.
- `supportsProjectWorkspace`: whether the agent can run against a local project directory or worktree.
- `supportsApprovalInterception`: whether adapter-level approval prompt detection is expected.

Phase 2 declares approval interception for Codex CLI and Claude Code as a capability target, but the platform does not yet provide full command sandboxing. Do not document Phase 2 as a command firewall.

## Current PTY CLI Behavior

`generic-pty`, `codex-cli`, `claude-cli`, and `glm-cli` are PTY-based. They share these runtime semantics:

1. The task room calls `POST /api/task-rooms/:id/agents/start` with an `adapterId`, optional `roleId`, optional `command`, optional `args`, and optional `cwd` or `worktreePath`.
2. The server resolves the adapter and command. Generic PTY requires an explicit command; Codex and Claude use discovered defaults when available.
3. `SessionManager` starts the process, writes the initial prompt through `formatUserInput`, and emits `agent.started`.
4. Raw terminal output is persisted as `pty.output` debug events.
5. Any `<agent-message intent="...">...</agent-message>` block in output becomes a public `message.agent` event.
6. Follow-up input uses `POST /api/task-rooms/:id/sessions/:sessionId/input` and is written through the adapter formatter.
7. Stop requests use `POST /api/task-rooms/:id/sessions/:sessionId/stop`; the PTY process is killed and an `agent.stopped` event is appended.

Lifecycle state is persisted into `agents` and `pty_sessions` via the task room event path. Runtime consumers should read current session state from `GET /api/task-rooms/:id/sessions` rather than reconstructing it from the full event stream.

`cli-once` is a one-shot variant of the same PTY launch path. It declares `supportsInteractiveSession: false` and is intended for commands that run once, emit an `<agent-message>`, and exit.

## Cloud API Bridge Adapter

`harness-agent` is an experimental cloud API adapter. It does not talk to a PTY CLI directly; it launches a local Node bridge process (`harness-bridge.mjs`) that reads prompt lines from stdin, forwards them to an OpenAI-compatible HTTP chat endpoint, and writes the response wrapped in `<agent-message>`.

Configuration comes from environment variables:

- `HARNESS_API_URL` — required base URL (the bridge appends `/chat/completions` if not already present).
- `HARNESS_API_KEY` — optional bearer token.
- `HARNESS_MODEL` — optional model name.

The bridge keeps a conversation history for the lifetime of the session, so follow-up input continues the same remote conversation.

## Editor Bridge Adapter

`cursor-agent` is an experimental editor-bridge adapter. Like `harness-agent`, it launches a local Node bridge (`editor-bridge.mjs`) and forwards prompts to an OpenAI-compatible HTTP endpoint. It is intended for Cursor-style editor agents and is configured with:

- `EDITOR_BRIDGE_URL` — required base URL (the bridge appends `/chat/completions` if not already present).
- `EDITOR_BRIDGE_API_KEY` — optional bearer token.
- `EDITOR_BRIDGE_MODEL` — optional model name.

The bridge uses `__EDITOR_BRIDGE_END__` framing so multi-line prompts are sent as one message.

## Approval Prompt Interception

`GenericPtyAdapter` (and adapters that extend it) can detect common CLI approval prompts such as `Allow?` or `[y/N]`. When detected, the session manager calls the registered approval-request callback, which creates an `approval.requested` event and a pending approval. When the user approves/rejects in the UI, the approval route calls `SessionManager.sendApprovalDecision`, which writes `y\r` or `n\r` back to the PTY.

This is experimental and pattern-based; it is not a complete command sandbox.

## Structured Output Contract

The shared prompt asks CLI agents to speak to the group chat with:

```xml
<agent-message intent="status">Ready to work.</agent-message>
```

Supported intent values are currently prompt-level conventions: `status`, `question`, `proposal`, `result`, and `blocker`. The parser stores the content as Markdown and marks it `structured: true`.

If an agent prints ordinary terminal text, that output remains visible as `pty.output` but is not promoted to the public group chat.

## Adding A New Adapter

1. Add or update an `AgentAdapterDescriptor` with an honest `kind`, `maturity`, `availability`, and capability set.
2. Implement `buildInitialPrompt`, `formatUserInput`, and `parseOutput` if the adapter is runnable.
3. Register runnable adapters in `AgentRegistry`.
4. Add command discovery only when there is a stable local command name or explicit configuration source.
5. Add tests for descriptor listing, discovery, prompt construction, input formatting, output parsing, and session lifecycle.
6. Update `docs/agent-compatibility-matrix.md` and `docs/adapter-runtime-local-setup.md`.

## Safety Boundaries

Phase 2 safety is based on visible PTY logs, persisted lifecycle events, and project/worktree selection. It does not intercept every command a CLI agent may run inside its own process. Stronger command approval, network controls, filesystem policy, and idle/approval prompt detection remain later adapter/runtime hardening work.
