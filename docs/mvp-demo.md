# MVP Demo Script

1. Start the backend with `npm run dev`.
2. Start the frontend with `npm run dev:web`.
3. Open `http://127.0.0.1:5173`.
4. Create a task using the Architecture Design template.
5. Open the task room.
6. Confirm the Runtime panel lists adapter presets from `GET /api/agents/adapters`.
7. Start a Generic PTY agent with a command that prints `<agent-message intent="status">Ready</agent-message>`.
8. Confirm the session appears as running and the message appears in the room timeline.
9. Send follow-up input from the Runtime panel.
10. Stop the session and confirm the status changes to stopped.
11. Trigger a decision request.
12. Resolve the decision.
13. Generate a report and verify `.multi-agent/tasks/<task-id>/report.md` exists.

The demo validates the MVP path: task room creation, adapter preset listing, event persistence, persistent session output, structured agent messages, follow-up input, session stopping, human decision handling, and durable report artifacts.

For real local coding agents, see `docs/adapter-runtime-local-setup.md` before launching Codex CLI or Claude Code. Phase 2 provides worktree-friendly runtime controls and visible logs, not complete command sandboxing.
