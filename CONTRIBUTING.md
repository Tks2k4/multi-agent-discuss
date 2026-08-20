# Contributing to Multi-Agent Workbench

Thanks for contributing! This project is a local-first multi-agent orchestration workbench. The guide below keeps contributions consistent and reviewable.

## Development Setup

```bash
npm install
npm run dev        # backend on http://127.0.0.1:3020
npm run dev:web    # web UI on http://127.0.0.1:5173
```

Useful checks:

```bash
npm run typecheck
npm test
npm run build
```

## Project Layout

- `apps/server` — Fastify API, event store, PTY runtime, orchestrator, approvals, worktrees
- `apps/web` — React + Vite workbench UI
- `packages/shared` — shared event protocol, projections, and API types
- `docs` — design, adapter guides, compatibility matrix
- `.multi-agent` — local role cards, task templates, runtime data (mostly gitignored)

## How to Add an Agent Adapter

1. Add a descriptor and adapter implementation under `apps/server/src/sessions/adapters`.
2. Register it in `AgentRegistry`.
3. Add command discovery in `AgentRegistry.list()` when there is a stable executable name.
4. Add tests for descriptor listing, prompt construction, input formatting, and output parsing.
5. Update:
   - `docs/agent-compatibility-matrix.md`
   - `docs/adapter-development.md`
   - `docs/adapter-runtime-local-setup.md`
   - `README.md` adapter table if user-facing

Adapters must be honest about `kind`, `maturity`, `availability`, and capabilities.

## How to Add an Event Type

1. Add the type to the `EventType` union in `packages/shared/src/events.ts`.
2. Add a projection in `packages/shared/src/room-state.ts` if the UI needs derived state.
3. Persist any derived tables in `apps/server/src/task-rooms/task-room-service.ts`.
4. Add tests in `packages/shared/tests/` and relevant server route tests.

## Worktree / Diff Review

Worktree changes are event-sourced:

- `worktree.created`
- `worktree.diff_updated`
- `worktree.patch_created`
- `worktree.merged`
- `worktree.discarded`

Merge actions go through a high-risk approval request. The approval resolution hook lives in `apps/server/src/approvals/approval-routes.ts`.

## Testing Notes

- The repo uses Vitest.
- Server tests that touch git require a local `git` executable.
- If you add a `.mjs` runtime asset under `apps/server/src`, it is copied to `dist` by `apps/server/scripts/copy-assets.mjs`.

## Commit Conventions

Use conventional commit prefixes, e.g. `feat:`, `fix:`, `docs:`, `test:`, `refactor:`. Keep each commit focused and include related tests/docs.
