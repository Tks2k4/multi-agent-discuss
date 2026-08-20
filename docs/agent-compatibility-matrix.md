# Agent Compatibility Matrix

Phase 2 separates adapter maturity from local availability. A runnable adapter can still be `unsupported` on a given machine when its command is not discoverable.

| Adapter ID | Agent | Kind | Availability | Maturity | Command Source | Interactive Session | File Editing | Structured Output | Approval Interception | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `generic-pty` | Generic PTY CLI | `pty-cli` | `configured` | `mvp` | User-supplied command override | Yes | Depends on command | Prompt-based `<agent-message>` | No | Use for local scripts, fake agents, or CLIs without a dedicated adapter. |
| `cli-once` | One-shot CLI | `cli-once` | `configured` | `experimental` | User-supplied command override | No | Depends on command | Prompt-based `<agent-message>` | No | Run once, produce output, then exit. |
| `codex-cli` | Codex CLI | `pty-cli` | `installed` if `codex.exe` or `codex` is found; otherwise `unsupported` | `mvp` | Auto-discovered default command or explicit override | Yes | Yes | Prompt-based `<agent-message>` | Capability declared; sandboxing not complete | First real coding-agent adapter target. |
| `claude-cli` | Claude Code | `pty-cli` | `installed` if `claude.exe` or `claude` is found; otherwise `unsupported` | `mvp` | Auto-discovered default command or explicit override | Yes | Yes | Prompt-based `<agent-message>` | Capability declared; sandboxing not complete | First real Claude adapter target. |
| `glm-cli` | GLM CLI | `pty-cli` | `installed` if `glm.exe` or `glm` is found; otherwise `unsupported` | `experimental` | Auto-discovered default command or explicit override | Yes | Yes | Prompt-based `<agent-message>` | No | Shares the same PTY CLI contract as Codex/Claude; treat as experimental until the GLM CLI IO contract is confirmed. |
| `cursor-agent` | Cursor-style Agent | `editor-bridge` | `configured` if `EDITOR_BRIDGE_URL` is set; otherwise `unsupported` | `experimental` | Local Node bridge + `EDITOR_BRIDGE_URL` / `EDITOR_BRIDGE_API_KEY` / `EDITOR_BRIDGE_MODEL` | Yes (bridge keeps a local session) | Yes, bridge-dependent | Prompt-based `<agent-message>` from bridge output | No | Sends OpenAI-compatible chat requests through a local bridge process; intended as a Cursor-style editor bridge. |
| `harness-agent` | Harness-style Agent | `cloud-api` | `configured` if `HARNESS_API_URL` is set; otherwise `unsupported` | `experimental` | Local Node bridge + `HARNESS_API_URL` / `HARNESS_API_KEY` / `HARNESS_MODEL` | Yes (bridge keeps a local session) | No local file editing | Prompt-based `<agent-message>` from API output | No | Sends OpenAI-compatible chat requests through a local bridge process; API-dependent. |

## Availability Definitions

- `installed`: the adapter can run with an auto-discovered command on this machine.
- `configured`: the adapter is runnable once the user provides command details.
- `planned`: the project documents intended support but does not include a runnable adapter.
- `unsupported`: runnable adapter code exists, but required local discovery failed.

## Current Support Notes

Codex CLI and Claude Code remain the primary local CLI adapters. `cli-once` is an experimental one-shot CLI adapter for commands that run once and exit. `glm-cli` is an experimental PTY CLI adapter with the same command discovery and `<agent-message>` contract. `harness-agent` is an experimental cloud API adapter backed by a local Node bridge: it is listed as `configured` when `HARNESS_API_URL` is present, otherwise `unsupported`. `cursor-agent` is an experimental editor-bridge adapter backed by a local Node bridge: it is listed as `configured` when `EDITOR_BRIDGE_URL` is present, otherwise `unsupported`.

No Phase 2 adapter should be described as a complete sandbox. The platform can launch agents in a chosen workspace/worktree, persist PTY logs, and expose lifecycle events, but it does not yet block every dangerous command issued inside a CLI agent.
