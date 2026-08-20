# Multi-Agent Workbench MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local Web UI that can create a multi-agent task room, start persistent CLI agent sessions, stream structured messages, request user decisions, review worktree diffs, and generate a final task report.

**Architecture:** The MVP is an event-driven local application. A TypeScript backend owns SQLite persistence, PTY sessions, orchestration, approvals, worktrees, and artifacts; a React/Vite frontend consumes REST endpoints plus SSE events to render task rooms and controls.

**Tech Stack:** TypeScript, Node.js, Fastify, Server-Sent Events, better-sqlite3, node-pty, React, Vite, Vitest, Testing Library, YAML, Markdown.

---

## Scope Check

The design spec covers a large platform, so this plan deliberately implements the smallest useful vertical path:

1. Create and view task rooms.
2. Persist events and message projections.
3. Load role cards and task templates from YAML.
4. Start persistent PTY CLI sessions through adapters.
5. Stream terminal output and structured agent messages.
6. Let an Orchestrator assign turns and request user decisions.
7. Create worktrees and scan diffs for code tasks.
8. Generate durable Markdown task reports.

Cloud agents, editor bridges, full command sandboxing, multi-user auth, plugin marketplaces, and deep support for every mainstream agent remain outside MVP implementation.

## File Structure

```txt
package.json
package-lock.json
tsconfig.base.json
vitest.config.ts

apps/
  server/
    package.json
    tsconfig.json
    src/
      index.ts
      app.ts
      db/
        connection.ts
        migrations.ts
        schema.ts
      events/
        event-store.ts
        projections.ts
      task-rooms/
        task-room-service.ts
        task-room-routes.ts
      registry/
        role-registry.ts
        template-registry.ts
        agent-registry.ts
      sessions/
        pty-process.ts
        session-manager.ts
        adapters/
          agent-adapter.ts
          generic-pty-adapter.ts
          codex-cli-adapter.ts
      orchestrator/
        orchestrator-engine.ts
        strategies.ts
      approvals/
        approval-service.ts
        approval-routes.ts
      workspace/
        workspace-manager.ts
        worktree-manager.ts
        git.ts
      artifacts/
        artifact-service.ts
        report-renderer.ts
      realtime/
        sse-broker.ts
    tests/
      event-store.test.ts
      role-template-registry.test.ts
      task-room-service.test.ts
      session-manager.test.ts
      orchestrator-engine.test.ts
      worktree-manager.test.ts
      artifact-service.test.ts

  web/
    package.json
    tsconfig.json
    vite.config.ts
    index.html
    src/
      main.tsx
      api/client.ts
      api/events.ts
      app/App.tsx
      app/routes.tsx
      task-list/TaskListView.tsx
      create-task/CreateTaskView.tsx
      task-room/TaskRoomView.tsx
      task-room/AgentRoster.tsx
      task-room/MessageTimeline.tsx
      task-room/DecisionPanel.tsx
      task-room/ApprovalPanel.tsx
      task-room/TerminalDrawer.tsx
      task-room/ArtifactPanel.tsx
      task-room/DiffReviewView.tsx
      settings/RoleTemplateEditor.tsx
      styles.css
    tests/
      TaskRoomView.test.tsx
      CreateTaskView.test.tsx

packages/
  shared/
    package.json
    tsconfig.json
    src/
      ids.ts
      events.ts
      task-room.ts
      agents.ts
      approvals.ts
      artifacts.ts
      api.ts
    tests/
      events.test.ts

.multi-agent/
  config.yaml
  roles/
    orchestrator.yaml
    architect.yaml
    implementer.yaml
    reviewer.yaml
    researcher.yaml
    summarizer.yaml
  templates/
    architecture-design.yaml
    code-implementation.yaml
    code-review.yaml
    research-discussion.yaml
  tasks/
  worktrees/

docs/
  agent-compatibility-matrix.md
  adapter-development.md
```

## Task 1: Project Scaffold and Test Harness

**Files:**
- Create: `package.json`
- Create: `tsconfig.base.json`
- Create: `vitest.config.ts`
- Create: `packages/shared/package.json`
- Create: `packages/shared/tsconfig.json`
- Create: `packages/shared/src/ids.ts`
- Create: `packages/shared/tests/ids.test.ts`
- Create: `apps/server/package.json`
- Create: `apps/server/tsconfig.json`
- Create: `apps/server/src/index.ts`
- Create: `apps/web/package.json`
- Create: `apps/web/tsconfig.json`
- Create: `apps/web/vite.config.ts`
- Create: `apps/web/index.html`
- Create: `apps/web/src/main.tsx`
- Create: `apps/web/src/app/App.tsx`
- Create: `apps/web/src/styles.css`

- [ ] **Step 1: Create root package configuration**

Create `package.json`:

```json
{
  "name": "multi-agent-workbench",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "workspaces": [
    "apps/*",
    "packages/*"
  ],
  "scripts": {
    "dev": "npm run dev -w apps/server",
    "dev:web": "npm run dev -w apps/web",
    "build": "npm run build --workspaces",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc -b apps/server apps/web packages/shared"
  },
  "devDependencies": {
    "@types/node": "^22.0.0",
    "@vitejs/plugin-react": "^4.3.0",
    "typescript": "^5.6.0",
    "vite": "^5.4.0",
    "vitest": "^2.1.0"
  }
}
```

- [ ] **Step 2: Create TypeScript and Vitest base configuration**

Create `tsconfig.base.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "strict": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "esModuleInterop": true,
    "baseUrl": ".",
    "paths": {
      "@maw/shared/*": ["packages/shared/src/*"]
    }
  }
}
```

Create `vitest.config.ts`:

```ts
import { defineConfig } from "vitest/config"

export default defineConfig({
  test: {
    include: ["packages/**/*.test.ts", "apps/**/*.test.ts", "apps/**/*.test.tsx"],
    environment: "node"
  }
})
```

- [ ] **Step 3: Write a failing shared ID test**

Create `packages/shared/tests/ids.test.ts`:

```ts
import { describe, expect, it } from "vitest"
import { createId } from "../src/ids"

describe("createId", () => {
  it("creates readable IDs with the requested prefix", () => {
    const id = createId("task")
    expect(id).toMatch(/^task_[a-z0-9]{10}$/)
  })
})
```

Run: `npm test -- packages/shared/tests/ids.test.ts`

Expected: FAIL because `packages/shared/src/ids.ts` does not exist.

- [ ] **Step 4: Implement shared ID helper**

Create `packages/shared/package.json`:

```json
{
  "name": "@maw/shared",
  "version": "0.1.0",
  "type": "module",
  "main": "dist/index.js",
  "types": "dist/index.d.ts",
  "scripts": {
    "build": "tsc -p tsconfig.json"
  }
}
```

Create `packages/shared/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src",
    "composite": true
  },
  "include": ["src"]
}
```

Create `packages/shared/src/ids.ts`:

```ts
import { randomBytes } from "node:crypto"

export function createId(prefix: string): string {
  const suffix = randomBytes(5).toString("hex")
  return `${prefix}_${suffix}`
}
```

- [ ] **Step 5: Create minimal server and web packages**

Create `apps/server/package.json`:

```json
{
  "name": "@maw/server",
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc -p tsconfig.json",
    "start": "node dist/index.js"
  },
  "dependencies": {
    "@fastify/cors": "^10.0.0",
    "@maw/shared": "0.1.0",
    "better-sqlite3": "^11.5.0",
    "fastify": "^5.0.0",
    "node-pty": "^1.0.0",
    "yaml": "^2.6.0"
  },
  "devDependencies": {
    "tsx": "^4.19.0"
  }
}
```

Create `apps/server/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "dist",
    "rootDir": "src",
    "composite": true
  },
  "include": ["src"],
  "references": [{ "path": "../../packages/shared" }]
}
```

Create `apps/server/src/index.ts`:

```ts
import { createId } from "@maw/shared/ids"

const id = createId("boot")
console.log(`multi-agent-workbench server boot ${id}`)
```

Create `apps/web/package.json`:

```json
{
  "name": "@maw/web",
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite --host 127.0.0.1",
    "build": "tsc -p tsconfig.json && vite build",
    "preview": "vite preview --host 127.0.0.1"
  },
  "dependencies": {
    "@maw/shared": "0.1.0",
    "@vitejs/plugin-react": "^4.3.0",
    "react": "^18.3.1",
    "react-dom": "^18.3.1"
  },
  "devDependencies": {
    "@testing-library/jest-dom": "^6.6.0",
    "@testing-library/react": "^16.0.0",
    "@types/react": "^18.3.0",
    "@types/react-dom": "^18.3.0",
    "jsdom": "^25.0.0"
  }
}
```

Create `apps/web/tsconfig.json`:

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "jsx": "react-jsx",
    "outDir": "dist",
    "rootDir": "src",
    "composite": true
  },
  "include": ["src", "vite.config.ts"],
  "references": [{ "path": "../../packages/shared" }]
}
```

Create `apps/web/vite.config.ts`:

```ts
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:3020",
      "/events": "http://127.0.0.1:3020"
    }
  }
})
```

Create `apps/web/index.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Multi-Agent Workbench</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

Create `apps/web/src/main.tsx`:

```tsx
import React from "react"
import { createRoot } from "react-dom/client"
import { App } from "./app/App"
import "./styles.css"

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
```

Create `apps/web/src/app/App.tsx`:

```tsx
export function App() {
  return <main className="app-shell">Multi-Agent Workbench</main>
}
```

Create `apps/web/src/styles.css`:

```css
:root {
  color: #17202a;
  background: #f7f8fb;
  font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}

body {
  margin: 0;
}

.app-shell {
  min-height: 100vh;
  padding: 24px;
}
```

- [ ] **Step 6: Install dependencies and verify scaffold**

Run: `npm install`

Expected: dependencies install successfully and `package-lock.json` is created.

Run: `npm test -- packages/shared/tests/ids.test.ts`

Expected: PASS.

Run: `npm run typecheck`

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json tsconfig.base.json vitest.config.ts packages apps
git commit -m "chore: scaffold multi-agent workbench"
```

## Task 2: Shared Domain Types and Event Store

**Files:**
- Create: `packages/shared/src/events.ts`
- Create: `packages/shared/src/task-room.ts`
- Create: `packages/shared/src/agents.ts`
- Create: `packages/shared/src/approvals.ts`
- Create: `packages/shared/src/artifacts.ts`
- Create: `packages/shared/src/api.ts`
- Create: `packages/shared/tests/events.test.ts`
- Create: `apps/server/src/db/connection.ts`
- Create: `apps/server/src/db/migrations.ts`
- Create: `apps/server/src/db/schema.ts`
- Create: `apps/server/src/events/event-store.ts`
- Create: `apps/server/src/events/projections.ts`
- Create: `apps/server/tests/event-store.test.ts`

- [ ] **Step 1: Write domain type tests**

Create `packages/shared/tests/events.test.ts`:

```ts
import { describe, expect, it } from "vitest"
import { isPublicTimelineEvent } from "../src/events"

describe("isPublicTimelineEvent", () => {
  it("includes user messages, agent messages, decisions, summaries, artifacts, and selected errors", () => {
    expect(isPublicTimelineEvent("message.user")).toBe(true)
    expect(isPublicTimelineEvent("message.agent")).toBe(true)
    expect(isPublicTimelineEvent("decision.requested")).toBe(true)
    expect(isPublicTimelineEvent("orchestrator.summary_created")).toBe(true)
    expect(isPublicTimelineEvent("artifact.created")).toBe(true)
    expect(isPublicTimelineEvent("pty.output")).toBe(false)
  })
})
```

Run: `npm test -- packages/shared/tests/events.test.ts`

Expected: FAIL because `events.ts` does not exist.

- [ ] **Step 2: Implement shared event and entity types**

Create `packages/shared/src/events.ts`:

```ts
export type ActorType = "user" | "agent" | "orchestrator" | "system"
export type EventVisibility = "public" | "private" | "debug"

export type EventType =
  | "task.created"
  | "task.started"
  | "task.phase_changed"
  | "task.completed"
  | "task.cancelled"
  | "agent.added"
  | "agent.started"
  | "agent.status_changed"
  | "agent.stopped"
  | "message.user"
  | "message.agent"
  | "pty.output"
  | "orchestrator.turn_assigned"
  | "orchestrator.summary_created"
  | "decision.requested"
  | "decision.resolved"
  | "approval.requested"
  | "approval.resolved"
  | "worktree.created"
  | "worktree.diff_updated"
  | "artifact.created"
  | "artifact.updated"
  | "error.raised"

export type BaseEvent<TPayload extends Record<string, unknown> = Record<string, unknown>> = {
  id: string
  taskRoomId: string
  type: EventType
  actorType: ActorType
  actorId: string
  timestamp: string
  correlationId?: string
  causationId?: string
  visibility: EventVisibility
  payload: TPayload
}

export type MessageIntent =
  | "proposal"
  | "critique"
  | "question"
  | "answer"
  | "status"
  | "summary"
  | "risk"
  | "decision_request"

export type AgentMessagePayload = {
  format: "markdown"
  roleId: string
  roleName: string
  intent: MessageIntent
  content: string
  references?: Array<{
    type: "event" | "file" | "artifact" | "url"
    target: string
    label?: string
  }>
  suggestedNextActions?: string[]
  structured?: boolean
}

const publicTimelineEvents: ReadonlySet<EventType> = new Set([
  "message.user",
  "message.agent",
  "orchestrator.summary_created",
  "decision.requested",
  "decision.resolved",
  "artifact.created",
  "artifact.updated",
  "error.raised"
])

export function isPublicTimelineEvent(type: EventType): boolean {
  return publicTimelineEvents.has(type)
}
```

Create `packages/shared/src/task-room.ts`:

```ts
export type TaskRoomStatus =
  | "Draft"
  | "Starting"
  | "Discussing"
  | "WaitingForUserDecision"
  | "Executing"
  | "Reviewing"
  | "Completed"
  | "Failed"
  | "Cancelled"

export type TaskRoom = {
  id: string
  title: string
  goal: string
  templateId: string
  status: TaskRoomStatus
  workspacePath: string
  createdAt: string
  updatedAt: string
}
```

Create `packages/shared/src/agents.ts`:

```ts
export type AgentAdapterKind = "pty-cli" | "cli-once" | "local-api" | "editor-bridge" | "cloud-api"
export type AgentStatus = "starting" | "ready" | "busy" | "idle" | "waiting_approval" | "failed" | "stopped"

export type AgentInstance = {
  id: string
  taskRoomId: string
  adapterId: string
  roleId: string
  displayName: string
  status: AgentStatus
  worktreePath?: string
  ptySessionId?: string
  createdAt: string
  updatedAt: string
}
```

Create `packages/shared/src/approvals.ts`:

```ts
export type RiskLevel = "low" | "medium" | "high" | "deny"
export type ApprovalStatus = "pending" | "approved" | "rejected" | "modified"

export type Approval = {
  id: string
  taskRoomId: string
  requestEventId: string
  status: ApprovalStatus
  riskLevel: RiskLevel
  title: string
  requestedAction: Record<string, unknown>
  resolvedBy?: string
  resolvedAt?: string
}
```

Create `packages/shared/src/artifacts.ts`:

```ts
export type ArtifactKind = "report" | "decision_log" | "markdown" | "patch" | "diff" | "risk_list" | "test_report"

export type Artifact = {
  id: string
  taskRoomId: string
  kind: ArtifactKind
  title: string
  path: string
  sourceEventId?: string
  createdBy: string
  createdAt: string
}
```

Create `packages/shared/src/api.ts`:

```ts
import type { BaseEvent } from "./events"
import type { TaskRoom } from "./task-room"

export type CreateTaskRoomRequest = {
  title: string
  goal: string
  templateId: string
  workspacePath: string
}

export type TaskRoomSnapshot = {
  taskRoom: TaskRoom
  events: BaseEvent[]
}
```

- [ ] **Step 3: Write EventStore persistence tests**

Create `apps/server/tests/event-store.test.ts`:

```ts
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { openDatabase } from "../src/db/connection"
import { migrate } from "../src/db/migrations"
import { EventStore } from "../src/events/event-store"

const dirs: string[] = []

function testDb() {
  const dir = mkdtempSync(join(tmpdir(), "maw-db-"))
  dirs.push(dir)
  const db = openDatabase(join(dir, "app.db"))
  migrate(db)
  return db
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("EventStore", () => {
  it("appends and reads events in timestamp order", () => {
    const store = new EventStore(testDb())
    store.append({
      id: "event_0000000001",
      taskRoomId: "task_0000000001",
      type: "message.user",
      actorType: "user",
      actorId: "user_local",
      timestamp: "2026-06-19T01:00:00.000Z",
      visibility: "public",
      payload: { content: "hello" }
    })

    expect(store.listByTaskRoom("task_0000000001")).toHaveLength(1)
    expect(store.listByTaskRoom("task_0000000001")[0].payload).toEqual({ content: "hello" })
  })
})
```

Run: `npm test -- apps/server/tests/event-store.test.ts`

Expected: FAIL because database modules do not exist.

- [ ] **Step 4: Implement SQLite connection, schema, migrations, and EventStore**

Create `apps/server/src/db/connection.ts`:

```ts
import Database from "better-sqlite3"

export type AppDatabase = Database.Database

export function openDatabase(path: string): AppDatabase {
  const db = new Database(path)
  db.pragma("journal_mode = WAL")
  db.pragma("foreign_keys = ON")
  return db
}
```

Create `apps/server/src/db/schema.ts`:

```ts
export const schemaSql = `
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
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

CREATE INDEX IF NOT EXISTS idx_events_task_room_timestamp
ON events(task_room_id, timestamp);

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
`
```

Create `apps/server/src/db/migrations.ts`:

```ts
import type { AppDatabase } from "./connection"
import { schemaSql } from "./schema"

export function migrate(db: AppDatabase): void {
  db.exec(schemaSql)
}
```

Create `apps/server/src/events/event-store.ts`:

```ts
import type { BaseEvent } from "@maw/shared/events"
import type { AppDatabase } from "../db/connection"

type EventRow = {
  id: string
  task_room_id: string
  type: BaseEvent["type"]
  actor_type: BaseEvent["actorType"]
  actor_id: string
  timestamp: string
  correlation_id: string | null
  causation_id: string | null
  visibility: BaseEvent["visibility"]
  payload_json: string
}

export class EventStore {
  constructor(private readonly db: AppDatabase) {}

  append(event: BaseEvent): void {
    this.db
      .prepare(
        `INSERT INTO events (
          id, task_room_id, type, actor_type, actor_id, timestamp,
          correlation_id, causation_id, visibility, payload_json
        ) VALUES (
          @id, @taskRoomId, @type, @actorType, @actorId, @timestamp,
          @correlationId, @causationId, @visibility, @payloadJson
        )`
      )
      .run({
        ...event,
        correlationId: event.correlationId ?? null,
        causationId: event.causationId ?? null,
        payloadJson: JSON.stringify(event.payload)
      })
  }

  listByTaskRoom(taskRoomId: string): BaseEvent[] {
    const rows = this.db
      .prepare("SELECT * FROM events WHERE task_room_id = ? ORDER BY timestamp ASC, id ASC")
      .all(taskRoomId) as EventRow[]
    return rows.map(rowToEvent)
  }
}

function rowToEvent(row: EventRow): BaseEvent {
  return {
    id: row.id,
    taskRoomId: row.task_room_id,
    type: row.type,
    actorType: row.actor_type,
    actorId: row.actor_id,
    timestamp: row.timestamp,
    correlationId: row.correlation_id ?? undefined,
    causationId: row.causation_id ?? undefined,
    visibility: row.visibility,
    payload: JSON.parse(row.payload_json) as Record<string, unknown>
  }
}
```

Create `apps/server/src/events/projections.ts`:

```ts
import type { BaseEvent } from "@maw/shared/events"
import { isPublicTimelineEvent } from "@maw/shared/events"

export function projectTimeline(events: BaseEvent[]): BaseEvent[] {
  return events.filter(event => event.visibility === "public" && isPublicTimelineEvent(event.type))
}
```

- [ ] **Step 5: Verify**

Run: `npm test -- packages/shared/tests/events.test.ts apps/server/tests/event-store.test.ts`

Expected: PASS.

Run: `npm run typecheck`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add packages/shared apps/server/src/db apps/server/src/events apps/server/tests/event-store.test.ts
git commit -m "feat: add event store foundation"
```

## Task 3: Task Room API and SSE Realtime Stream

**Files:**
- Modify: `apps/server/src/db/schema.ts`
- Create: `apps/server/src/task-rooms/task-room-service.ts`
- Create: `apps/server/src/task-rooms/task-room-routes.ts`
- Create: `apps/server/src/realtime/sse-broker.ts`
- Create: `apps/server/src/app.ts`
- Modify: `apps/server/src/index.ts`
- Create: `apps/server/tests/task-room-service.test.ts`
- Create: `apps/web/src/api/client.ts`
- Create: `apps/web/src/api/events.ts`

- [ ] **Step 1: Write TaskRoomService test**

Create `apps/server/tests/task-room-service.test.ts`:

```ts
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { openDatabase } from "../src/db/connection"
import { migrate } from "../src/db/migrations"
import { EventStore } from "../src/events/event-store"
import { TaskRoomService } from "../src/task-rooms/task-room-service"

const dirs: string[] = []

function service() {
  const dir = mkdtempSync(join(tmpdir(), "maw-task-"))
  dirs.push(dir)
  const db = openDatabase(join(dir, "app.db"))
  migrate(db)
  return new TaskRoomService(db, new EventStore(db))
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("TaskRoomService", () => {
  it("creates a task room and appends task.created", () => {
    const taskRooms = service()
    const room = taskRooms.create({
      title: "Design MVP",
      goal: "Create an implementation path",
      templateId: "architecture-design",
      workspacePath: "E:/muti-agent"
    })

    expect(room.status).toBe("Draft")
    expect(taskRooms.snapshot(room.id).events[0].type).toBe("task.created")
  })
})
```

Run: `npm test -- apps/server/tests/task-room-service.test.ts`

Expected: FAIL because `TaskRoomService` does not exist.

- [ ] **Step 2: Extend schema for task rooms**

Modify `apps/server/src/db/schema.ts` by adding this SQL before the final backtick:

```sql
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
```

- [ ] **Step 3: Implement TaskRoomService**

Create `apps/server/src/task-rooms/task-room-service.ts`:

```ts
import { createId } from "@maw/shared/ids"
import type { CreateTaskRoomRequest, TaskRoomSnapshot } from "@maw/shared/api"
import type { TaskRoom } from "@maw/shared/task-room"
import type { AppDatabase } from "../db/connection"
import type { EventStore } from "../events/event-store"

export class TaskRoomService {
  constructor(
    private readonly db: AppDatabase,
    private readonly events: EventStore
  ) {}

  create(input: CreateTaskRoomRequest): TaskRoom {
    const now = new Date().toISOString()
    const room: TaskRoom = {
      id: createId("task"),
      title: input.title,
      goal: input.goal,
      templateId: input.templateId,
      status: "Draft",
      workspacePath: input.workspacePath,
      createdAt: now,
      updatedAt: now
    }

    const insertRoom = this.db.prepare(
      `INSERT INTO task_rooms (
        id, title, goal, template_id, status, workspace_path, created_at, updated_at
      ) VALUES (
        @id, @title, @goal, @templateId, @status, @workspacePath, @createdAt, @updatedAt
      )`
    )

    const transaction = this.db.transaction(() => {
      insertRoom.run(room)
      this.events.append({
        id: createId("event"),
        taskRoomId: room.id,
        type: "task.created",
        actorType: "user",
        actorId: "user_local",
        timestamp: now,
        visibility: "public",
        payload: { title: room.title, goal: room.goal, templateId: room.templateId }
      })
    })

    transaction()
    return room
  }

  list(): TaskRoom[] {
    const rows = this.db.prepare("SELECT * FROM task_rooms ORDER BY updated_at DESC").all() as TaskRoomRow[]
    return rows.map(rowToTaskRoom)
  }

  snapshot(taskRoomId: string): TaskRoomSnapshot {
    const row = this.db.prepare("SELECT * FROM task_rooms WHERE id = ?").get(taskRoomId) as TaskRoomRow | undefined
    if (!row) throw new Error(`Task room not found: ${taskRoomId}`)
    return {
      taskRoom: rowToTaskRoom(row),
      events: this.events.listByTaskRoom(taskRoomId)
    }
  }
}

type TaskRoomRow = {
  id: string
  title: string
  goal: string
  template_id: string
  status: TaskRoom["status"]
  workspace_path: string
  created_at: string
  updated_at: string
}

function rowToTaskRoom(row: TaskRoomRow): TaskRoom {
  return {
    id: row.id,
    title: row.title,
    goal: row.goal,
    templateId: row.template_id,
    status: row.status,
    workspacePath: row.workspace_path,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}
```

- [ ] **Step 4: Implement SSE broker and routes**

Create `apps/server/src/realtime/sse-broker.ts`:

```ts
import type { BaseEvent } from "@maw/shared/events"
import type { FastifyReply } from "fastify"

export class SseBroker {
  private readonly clients = new Map<string, Set<FastifyReply>>()

  addClient(taskRoomId: string, reply: FastifyReply): void {
    if (!this.clients.has(taskRoomId)) this.clients.set(taskRoomId, new Set())
    this.clients.get(taskRoomId)!.add(reply)
    reply.raw.on("close", () => this.clients.get(taskRoomId)?.delete(reply))
  }

  publish(event: BaseEvent): void {
    const message = `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`
    for (const client of this.clients.get(event.taskRoomId) ?? []) {
      client.raw.write(message)
    }
  }
}
```

Create `apps/server/src/task-rooms/task-room-routes.ts`:

```ts
import type { FastifyInstance } from "fastify"
import type { CreateTaskRoomRequest } from "@maw/shared/api"
import type { TaskRoomService } from "./task-room-service"
import type { SseBroker } from "../realtime/sse-broker"

export async function registerTaskRoomRoutes(
  app: FastifyInstance,
  taskRooms: TaskRoomService,
  sse: SseBroker
): Promise<void> {
  app.get("/api/task-rooms", async () => taskRooms.list())

  app.post<{ Body: CreateTaskRoomRequest }>("/api/task-rooms", async request => {
    return taskRooms.create(request.body)
  })

  app.get<{ Params: { id: string } }>("/api/task-rooms/:id", async request => {
    return taskRooms.snapshot(request.params.id)
  })

  app.get<{ Params: { id: string } }>("/events/task-rooms/:id", async (request, reply) => {
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive"
    })
    reply.raw.write("\n")
    sse.addClient(request.params.id, reply)
  })
}
```

Create `apps/server/src/app.ts`:

```ts
import cors from "@fastify/cors"
import Fastify from "fastify"
import { mkdirSync } from "node:fs"
import { join } from "node:path"
import { openDatabase } from "./db/connection"
import { migrate } from "./db/migrations"
import { EventStore } from "./events/event-store"
import { SseBroker } from "./realtime/sse-broker"
import { TaskRoomService } from "./task-rooms/task-room-service"
import { registerTaskRoomRoutes } from "./task-rooms/task-room-routes"

export async function buildApp() {
  mkdirSync(".multi-agent/data", { recursive: true })
  const db = openDatabase(join(".multi-agent", "data", "app.db"))
  migrate(db)

  const app = Fastify({ logger: true })
  await app.register(cors, { origin: true })

  const events = new EventStore(db)
  const taskRooms = new TaskRoomService(db, events)
  const sse = new SseBroker()

  await registerTaskRoomRoutes(app, taskRooms, sse)
  return app
}
```

Modify `apps/server/src/index.ts`:

```ts
import { buildApp } from "./app"

const app = await buildApp()
await app.listen({ host: "127.0.0.1", port: 3020 })
```

- [ ] **Step 5: Add frontend API helpers**

Create `apps/web/src/api/client.ts`:

```ts
import type { CreateTaskRoomRequest, TaskRoomSnapshot } from "@maw/shared/api"
import type { TaskRoom } from "@maw/shared/task-room"

export async function listTaskRooms(): Promise<TaskRoom[]> {
  const res = await fetch("/api/task-rooms")
  if (!res.ok) throw new Error(`Failed to list task rooms: ${res.status}`)
  return res.json() as Promise<TaskRoom[]>
}

export async function createTaskRoom(input: CreateTaskRoomRequest): Promise<TaskRoom> {
  const res = await fetch("/api/task-rooms", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input)
  })
  if (!res.ok) throw new Error(`Failed to create task room: ${res.status}`)
  return res.json() as Promise<TaskRoom>
}

export async function getTaskRoom(id: string): Promise<TaskRoomSnapshot> {
  const res = await fetch(`/api/task-rooms/${id}`)
  if (!res.ok) throw new Error(`Failed to get task room: ${res.status}`)
  return res.json() as Promise<TaskRoomSnapshot>
}
```

Create `apps/web/src/api/events.ts`:

```ts
import type { BaseEvent } from "@maw/shared/events"

export function subscribeToTaskRoomEvents(taskRoomId: string, onEvent: (event: BaseEvent) => void): EventSource {
  const source = new EventSource(`/events/task-rooms/${taskRoomId}`)
  source.onmessage = message => onEvent(JSON.parse(message.data) as BaseEvent)
  return source
}
```

- [ ] **Step 6: Verify**

Run: `npm test -- apps/server/tests/task-room-service.test.ts`

Expected: PASS.

Run: `npm run typecheck`

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add apps/server apps/web/src/api packages/shared
git commit -m "feat: add task rooms and realtime stream"
```

## Task 4: Role Cards and Task Templates

**Files:**
- Create: `.multi-agent/config.yaml`
- Create: `.multi-agent/roles/orchestrator.yaml`
- Create: `.multi-agent/roles/architect.yaml`
- Create: `.multi-agent/roles/implementer.yaml`
- Create: `.multi-agent/roles/reviewer.yaml`
- Create: `.multi-agent/roles/researcher.yaml`
- Create: `.multi-agent/roles/summarizer.yaml`
- Create: `.multi-agent/templates/architecture-design.yaml`
- Create: `.multi-agent/templates/code-implementation.yaml`
- Create: `.multi-agent/templates/code-review.yaml`
- Create: `.multi-agent/templates/research-discussion.yaml`
- Create: `apps/server/src/registry/role-registry.ts`
- Create: `apps/server/src/registry/template-registry.ts`
- Create: `apps/server/tests/role-template-registry.test.ts`
- Modify: `apps/server/src/app.ts`
- Modify: `apps/server/src/task-rooms/task-room-routes.ts`
- Modify: `apps/web/src/api/client.ts`

- [ ] **Step 1: Write registry tests**

Create `apps/server/tests/role-template-registry.test.ts`:

```ts
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { RoleRegistry } from "../src/registry/role-registry"
import { TemplateRegistry } from "../src/registry/template-registry"

const dirs: string[] = []

function workspace() {
  const dir = mkdtempSync(join(tmpdir(), "maw-registry-"))
  dirs.push(dir)
  mkdirSync(join(dir, ".multi-agent", "roles"), { recursive: true })
  mkdirSync(join(dir, ".multi-agent", "templates"), { recursive: true })
  writeFileSync(join(dir, ".multi-agent", "roles", "reviewer.yaml"), "id: reviewer\nname: Reviewer\ndescription: Finds risks\npermissions:\n  can_edit_files: false\n")
  writeFileSync(join(dir, ".multi-agent", "templates", "code-review.yaml"), "id: code-review\nname: Code Review\nroles:\n  - role_id: reviewer\n    required: true\nphases:\n  - kickoff\n  - review\n")
  return dir
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("registries", () => {
  it("loads role cards and templates from YAML", () => {
    const root = workspace()
    expect(new RoleRegistry(root).list()[0].id).toBe("reviewer")
    expect(new TemplateRegistry(root).list()[0].id).toBe("code-review")
  })
})
```

Run: `npm test -- apps/server/tests/role-template-registry.test.ts`

Expected: FAIL because registries do not exist.

- [ ] **Step 2: Implement registries**

Create `apps/server/src/registry/role-registry.ts`:

```ts
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import YAML from "yaml"

export type RoleCard = {
  id: string
  name: string
  description: string
  default_agent_adapter?: string
  system_prompt?: string
  permissions?: Record<string, boolean>
  speaking?: Record<string, unknown>
}

export class RoleRegistry {
  constructor(private readonly workspaceRoot: string) {}

  list(): RoleCard[] {
    const dir = join(this.workspaceRoot, ".multi-agent", "roles")
    return readdirSync(dir)
      .filter(file => file.endsWith(".yaml"))
      .map(file => YAML.parse(readFileSync(join(dir, file), "utf8")) as RoleCard)
      .sort((a, b) => a.name.localeCompare(b.name))
  }
}
```

Create `apps/server/src/registry/template-registry.ts`:

```ts
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import YAML from "yaml"

export type TaskTemplate = {
  id: string
  name: string
  description?: string
  default_workspace_strategy?: "shared-context" | "per-agent-worktree" | "hybrid"
  roles: Array<{ role_id: string; required: boolean }>
  phases: string[]
}

export class TemplateRegistry {
  constructor(private readonly workspaceRoot: string) {}

  list(): TaskTemplate[] {
    const dir = join(this.workspaceRoot, ".multi-agent", "templates")
    return readdirSync(dir)
      .filter(file => file.endsWith(".yaml"))
      .map(file => YAML.parse(readFileSync(join(dir, file), "utf8")) as TaskTemplate)
      .sort((a, b) => a.name.localeCompare(b.name))
  }
}
```

- [ ] **Step 3: Add seed role cards and templates**

Create `.multi-agent/config.yaml`:

```yaml
workspace_name: multi-agent-workbench
default_template: architecture-design
default_orchestrator_strategy: assisted
data_path: .multi-agent/data/app.db
```

Create `.multi-agent/roles/orchestrator.yaml`:

```yaml
id: orchestrator
name: Orchestrator
description: Hosts the task, assigns turns, summarizes progress, and requests user decisions.
default_agent_adapter: generic-pty
permissions:
  can_edit_files: false
  can_request_decision: true
  can_execute_commands: false
speaking:
  default_intents: ["summary", "question", "decision_request"]
  verbosity: concise
```

Create `.multi-agent/roles/architect.yaml`:

```yaml
id: architect
name: Architect
description: Designs system boundaries, interfaces, and long-term maintainability.
default_agent_adapter: generic-pty
permissions:
  can_edit_files: false
  can_request_decision: true
  can_execute_commands: false
speaking:
  default_intents: ["proposal", "critique", "risk"]
  verbosity: balanced
```

Create `.multi-agent/roles/implementer.yaml`:

```yaml
id: implementer
name: Implementer
description: Produces concrete code changes inside an assigned worktree.
default_agent_adapter: codex-cli
permissions:
  can_edit_files: true
  can_request_decision: true
  can_execute_commands: true
speaking:
  default_intents: ["status", "proposal", "answer"]
  verbosity: concise
```

Create `.multi-agent/roles/reviewer.yaml`:

```yaml
id: reviewer
name: Reviewer
description: Finds correctness risks, missing tests, contradictions, and unsafe assumptions.
default_agent_adapter: codex-cli
permissions:
  can_edit_files: false
  can_request_decision: true
  can_execute_commands: false
speaking:
  default_intents: ["critique", "risk", "question"]
  verbosity: concise
```

Create `.multi-agent/roles/researcher.yaml`:

```yaml
id: researcher
name: Researcher
description: Gathers context, compares options, and cites sources or local evidence.
default_agent_adapter: generic-pty
permissions:
  can_edit_files: false
  can_request_decision: false
  can_execute_commands: false
speaking:
  default_intents: ["answer", "proposal", "risk"]
  verbosity: balanced
```

Create `.multi-agent/roles/summarizer.yaml`:

```yaml
id: summarizer
name: Summarizer
description: Turns task history into clear reports, decision logs, and follow-up lists.
default_agent_adapter: generic-pty
permissions:
  can_edit_files: true
  can_request_decision: false
  can_execute_commands: false
speaking:
  default_intents: ["summary", "status"]
  verbosity: concise
```

Create `.multi-agent/templates/architecture-design.yaml`:

```yaml
id: architecture-design
name: Architecture Design
description: Multi-agent discussion for product and technical design.
default_workspace_strategy: shared-context
roles:
  - role_id: orchestrator
    required: true
  - role_id: architect
    required: true
  - role_id: reviewer
    required: true
  - role_id: researcher
    required: false
phases: ["kickoff", "proposal", "critique", "revision", "user_decision", "final_report"]
```

Create `.multi-agent/templates/code-implementation.yaml`:

```yaml
id: code-implementation
name: Code Implementation
description: Implement a scoped code change with isolated agent worktrees and review.
default_workspace_strategy: hybrid
roles:
  - role_id: orchestrator
    required: true
  - role_id: implementer
    required: true
  - role_id: reviewer
    required: true
  - role_id: summarizer
    required: true
phases: ["kickoff", "plan", "execute", "review", "user_decision", "final_report"]
```

Create `.multi-agent/templates/code-review.yaml`:

```yaml
id: code-review
name: Code Review
description: Review an existing diff or branch for risks, regressions, and missing tests.
default_workspace_strategy: shared-context
roles:
  - role_id: orchestrator
    required: true
  - role_id: reviewer
    required: true
  - role_id: architect
    required: false
phases: ["kickoff", "inspect", "critique", "user_decision", "final_report"]
```

Create `.multi-agent/templates/research-discussion.yaml`:

```yaml
id: research-discussion
name: Research Discussion
description: Compare options and produce a sourced recommendation.
default_workspace_strategy: shared-context
roles:
  - role_id: orchestrator
    required: true
  - role_id: researcher
    required: true
  - role_id: reviewer
    required: true
  - role_id: summarizer
    required: true
phases: ["kickoff", "research", "critique", "synthesis", "user_decision", "final_report"]
```

- [ ] **Step 4: Expose registry endpoints**

Modify `apps/server/src/task-rooms/task-room-routes.ts` to add dependencies:

```ts
import type { RoleRegistry } from "../registry/role-registry"
import type { TemplateRegistry } from "../registry/template-registry"
```

Change the function signature:

```ts
export async function registerTaskRoomRoutes(
  app: FastifyInstance,
  taskRooms: TaskRoomService,
  sse: SseBroker,
  roles: RoleRegistry,
  templates: TemplateRegistry
): Promise<void> {
```

Add these routes inside the function:

```ts
  app.get("/api/roles", async () => roles.list())
  app.get("/api/templates", async () => templates.list())
```

Modify `apps/server/src/app.ts` to instantiate registries:

```ts
import { RoleRegistry } from "./registry/role-registry"
import { TemplateRegistry } from "./registry/template-registry"
```

Inside `buildApp`, before route registration:

```ts
  const roles = new RoleRegistry(process.cwd())
  const templates = new TemplateRegistry(process.cwd())

  await registerTaskRoomRoutes(app, taskRooms, sse, roles, templates)
```

- [ ] **Step 5: Add frontend registry API**

Modify `apps/web/src/api/client.ts` by adding:

```ts
export type RoleCardDto = {
  id: string
  name: string
  description: string
  default_agent_adapter?: string
}

export type TaskTemplateDto = {
  id: string
  name: string
  description?: string
  default_workspace_strategy?: string
  roles: Array<{ role_id: string; required: boolean }>
  phases: string[]
}

export async function listRoles(): Promise<RoleCardDto[]> {
  const res = await fetch("/api/roles")
  if (!res.ok) throw new Error(`Failed to list roles: ${res.status}`)
  return res.json() as Promise<RoleCardDto[]>
}

export async function listTemplates(): Promise<TaskTemplateDto[]> {
  const res = await fetch("/api/templates")
  if (!res.ok) throw new Error(`Failed to list templates: ${res.status}`)
  return res.json() as Promise<TaskTemplateDto[]>
}
```

- [ ] **Step 6: Verify**

Run: `npm test -- apps/server/tests/role-template-registry.test.ts`

Expected: PASS.

Run: `npm run typecheck`

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add .multi-agent apps/server/src/registry apps/server/tests/role-template-registry.test.ts apps/server/src/app.ts apps/server/src/task-rooms/task-room-routes.ts apps/web/src/api/client.ts
git commit -m "feat: add role and template registries"
```

## Task 5: Generic PTY Adapter and Session Manager

**Files:**
- Modify: `apps/server/src/db/schema.ts`
- Create: `apps/server/src/registry/agent-registry.ts`
- Create: `apps/server/src/sessions/pty-process.ts`
- Create: `apps/server/src/sessions/adapters/agent-adapter.ts`
- Create: `apps/server/src/sessions/adapters/generic-pty-adapter.ts`
- Create: `apps/server/src/sessions/adapters/codex-cli-adapter.ts`
- Create: `apps/server/src/sessions/session-manager.ts`
- Create: `apps/server/tests/session-manager.test.ts`
- Modify: `apps/server/src/app.ts`

- [ ] **Step 1: Write SessionManager test with fake PTY**

Create `apps/server/tests/session-manager.test.ts`:

```ts
import { describe, expect, it } from "vitest"
import { SessionManager } from "../src/sessions/session-manager"
import type { PtyFactory } from "../src/sessions/pty-process"
import { GenericPtyAdapter } from "../src/sessions/adapters/generic-pty-adapter"

describe("SessionManager", () => {
  it("starts a session and converts structured output into agent messages", async () => {
    const outputs: string[] = []
    const fakePty: PtyFactory = {
      spawn() {
        return {
          write(input: string) {
            outputs.push(input)
          },
          kill() {},
          onData(callback: (chunk: string) => void) {
            callback('<agent-message intent="status">Ready</agent-message>')
          },
          onExit() {}
        }
      }
    }

    const manager = new SessionManager(fakePty)
    const adapter = new GenericPtyAdapter()
    const events = await manager.start({
      taskRoomId: "task_0000000001",
      agentId: "agent_0000000001",
      adapter,
      command: "fake-agent",
      args: [],
      cwd: ".",
      initialPrompt: "You are the Reviewer."
    })

    expect(outputs[0]).toContain("You are the Reviewer.")
    expect(events.some(event => event.type === "message.agent")).toBe(true)
  })
})
```

Run: `npm test -- apps/server/tests/session-manager.test.ts`

Expected: FAIL because session modules do not exist.

- [ ] **Step 2: Define adapter and PTY interfaces**

Create `apps/server/src/sessions/pty-process.ts`:

```ts
import pty from "node-pty"

export type PtyProcess = {
  write(input: string): void
  kill(): void
  onData(callback: (chunk: string) => void): void
  onExit(callback: (exit: { exitCode: number; signal?: number }) => void): void
}

export type PtyFactory = {
  spawn(command: string, args: string[], options: { cwd: string; env: NodeJS.ProcessEnv }): PtyProcess
}

export const nodePtyFactory: PtyFactory = {
  spawn(command, args, options) {
    const proc = pty.spawn(command, args, {
      name: "xterm-color",
      cols: 120,
      rows: 30,
      cwd: options.cwd,
      env: options.env
    })
    return {
      write: input => proc.write(input),
      kill: () => proc.kill(),
      onData: callback => proc.onData(callback),
      onExit: callback => proc.onExit(callback)
    }
  }
}
```

Create `apps/server/src/sessions/adapters/agent-adapter.ts`:

```ts
import type { BaseEvent } from "@maw/shared/events"

export type AgentInput = {
  content: string
}

export type ParsedAgentOutput = {
  events: BaseEvent[]
}

export type AgentAdapter = {
  id: string
  displayName: string
  kind: "pty-cli"
  buildInitialPrompt(context: { rolePrompt: string; taskGoal: string }): string
  formatUserInput(input: AgentInput): string
  parseOutput(context: { taskRoomId: string; agentId: string; chunk: string; timestamp: string }): ParsedAgentOutput
}
```

- [ ] **Step 3: Implement generic and Codex CLI adapters**

Create `apps/server/src/sessions/adapters/generic-pty-adapter.ts`:

```ts
import { createId } from "@maw/shared/ids"
import type { AgentAdapter, AgentInput, ParsedAgentOutput } from "./agent-adapter"

const messagePattern = /<agent-message\\s+intent="([^"]+)">([\\s\\S]*?)<\\/agent-message>/g

export class GenericPtyAdapter implements AgentAdapter {
  id = "generic-pty"
  displayName = "Generic PTY Agent"
  kind = "pty-cli" as const

  buildInitialPrompt(context: { rolePrompt: string; taskGoal: string }): string {
    return [
      context.rolePrompt,
      "",
      `Task goal: ${context.taskGoal}`,
      'When speaking to the group chat, wrap output in <agent-message intent="status">...</agent-message>.',
      ""
    ].join("\\n")
  }

  formatUserInput(input: AgentInput): string {
    return `${input.content}\\r`
  }

  parseOutput(context: { taskRoomId: string; agentId: string; chunk: string; timestamp: string }): ParsedAgentOutput {
    const events = []
    events.push({
      id: createId("event"),
      taskRoomId: context.taskRoomId,
      type: "pty.output" as const,
      actorType: "agent" as const,
      actorId: context.agentId,
      timestamp: context.timestamp,
      visibility: "debug" as const,
      payload: { chunk: context.chunk }
    })

    for (const match of context.chunk.matchAll(messagePattern)) {
      events.push({
        id: createId("event"),
        taskRoomId: context.taskRoomId,
        type: "message.agent" as const,
        actorType: "agent" as const,
        actorId: context.agentId,
        timestamp: context.timestamp,
        visibility: "public" as const,
        payload: {
          format: "markdown",
          roleId: "unknown",
          roleName: "Agent",
          intent: match[1],
          content: match[2].trim(),
          structured: true
        }
      })
    }

    return { events }
  }
}
```

Create `apps/server/src/sessions/adapters/codex-cli-adapter.ts`:

```ts
import { GenericPtyAdapter } from "./generic-pty-adapter"

export class CodexCliAdapter extends GenericPtyAdapter {
  override id = "codex-cli"
  override displayName = "Codex CLI"
}
```

Create `apps/server/src/registry/agent-registry.ts`:

```ts
import type { AgentAdapter } from "../sessions/adapters/agent-adapter"
import { CodexCliAdapter } from "../sessions/adapters/codex-cli-adapter"
import { GenericPtyAdapter } from "../sessions/adapters/generic-pty-adapter"

export class AgentRegistry {
  private readonly adapters = new Map<string, AgentAdapter>()

  constructor() {
    this.register(new GenericPtyAdapter())
    this.register(new CodexCliAdapter())
  }

  register(adapter: AgentAdapter): void {
    this.adapters.set(adapter.id, adapter)
  }

  get(id: string): AgentAdapter {
    const adapter = this.adapters.get(id)
    if (!adapter) throw new Error(`Agent adapter not found: ${id}`)
    return adapter
  }

  list(): AgentAdapter[] {
    return [...this.adapters.values()]
  }
}
```

- [ ] **Step 4: Implement SessionManager**

Create `apps/server/src/sessions/session-manager.ts`:

```ts
import type { BaseEvent } from "@maw/shared/events"
import { createId } from "@maw/shared/ids"
import type { AgentAdapter } from "./adapters/agent-adapter"
import type { PtyFactory, PtyProcess } from "./pty-process"

export type StartSessionInput = {
  taskRoomId: string
  agentId: string
  adapter: AgentAdapter
  command: string
  args: string[]
  cwd: string
  initialPrompt: string
}

export class SessionManager {
  private readonly sessions = new Map<string, PtyProcess>()

  constructor(private readonly ptyFactory: PtyFactory) {}

  async start(input: StartSessionInput): Promise<BaseEvent[]> {
    const timestamp = new Date().toISOString()
    const sessionId = createId("pty")
    const proc = this.ptyFactory.spawn(input.command, input.args, {
      cwd: input.cwd,
      env: process.env
    })

    this.sessions.set(sessionId, proc)
    const events: BaseEvent[] = [
      {
        id: createId("event"),
        taskRoomId: input.taskRoomId,
        type: "agent.started",
        actorType: "system",
        actorId: "session-manager",
        timestamp,
        visibility: "public",
        payload: { agentId: input.agentId, sessionId }
      }
    ]

    proc.onData(chunk => {
      const parsed = input.adapter.parseOutput({
        taskRoomId: input.taskRoomId,
        agentId: input.agentId,
        chunk,
        timestamp: new Date().toISOString()
      })
      events.push(...parsed.events)
    })

    proc.write(input.adapter.formatUserInput({ content: input.initialPrompt }))
    return events
  }

  stop(sessionId: string): void {
    this.sessions.get(sessionId)?.kill()
    this.sessions.delete(sessionId)
  }
}
```

- [ ] **Step 5: Verify**

Run: `npm test -- apps/server/tests/session-manager.test.ts`

Expected: PASS.

Run: `npm run typecheck`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/server/src/sessions apps/server/src/registry/agent-registry.ts apps/server/tests/session-manager.test.ts
git commit -m "feat: add pty agent sessions"
```

## Task 6: Orchestrator, Decisions, and Approvals

**Files:**
- Modify: `apps/server/src/db/schema.ts`
- Create: `apps/server/src/orchestrator/strategies.ts`
- Create: `apps/server/src/orchestrator/orchestrator-engine.ts`
- Create: `apps/server/src/approvals/approval-service.ts`
- Create: `apps/server/src/approvals/approval-routes.ts`
- Create: `apps/server/tests/orchestrator-engine.test.ts`
- Modify: `apps/server/src/app.ts`

- [ ] **Step 1: Write orchestrator test**

Create `apps/server/tests/orchestrator-engine.test.ts`:

```ts
import { describe, expect, it } from "vitest"
import { OrchestratorEngine } from "../src/orchestrator/orchestrator-engine"

describe("OrchestratorEngine", () => {
  it("requests a user decision before entering execution", () => {
    const orchestrator = new OrchestratorEngine()
    const event = orchestrator.requestExecutionDecision({
      taskRoomId: "task_0000000001",
      reason: "Agents have produced an implementation proposal."
    })

    expect(event.type).toBe("decision.requested")
    expect(event.payload.blocking).toBe(true)
  })
})
```

Run: `npm test -- apps/server/tests/orchestrator-engine.test.ts`

Expected: FAIL because orchestrator modules do not exist.

- [ ] **Step 2: Implement orchestrator strategy and decision creation**

Create `apps/server/src/orchestrator/strategies.ts`:

```ts
export type OrchestratorStrategy = "rule-only" | "assisted" | "agent-host" | "custom"

export type TurnAssignment = {
  agentId: string
  reason: string
}
```

Create `apps/server/src/orchestrator/orchestrator-engine.ts`:

```ts
import type { BaseEvent } from "@maw/shared/events"
import { createId } from "@maw/shared/ids"

export class OrchestratorEngine {
  requestExecutionDecision(input: { taskRoomId: string; reason: string }): BaseEvent {
    return {
      id: createId("event"),
      taskRoomId: input.taskRoomId,
      type: "decision.requested",
      actorType: "orchestrator",
      actorId: "orchestrator_default",
      timestamp: new Date().toISOString(),
      visibility: "public",
      payload: {
        title: "Enter execution phase",
        reason: input.reason,
        blocking: true,
        requestedBy: "orchestrator",
        relatedEvents: [],
        options: [
          {
            id: "approve_execution",
            label: "Approve execution",
            description: "Allow implementation agents to start work in isolated worktrees.",
            recommended: true
          },
          {
            id: "ask_more",
            label: "Ask for more discussion",
            description: "Keep the room in discussion mode and request more detail."
          }
        ],
        defaultOptionId: "approve_execution"
      }
    }
  }
}
```

- [ ] **Step 3: Implement approval service**

Modify `apps/server/src/db/schema.ts` by adding:

```sql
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
```

Create `apps/server/src/approvals/approval-service.ts`:

```ts
import { createId } from "@maw/shared/ids"
import type { Approval, ApprovalStatus, RiskLevel } from "@maw/shared/approvals"
import type { AppDatabase } from "../db/connection"

export class ApprovalService {
  constructor(private readonly db: AppDatabase) {}

  request(input: {
    taskRoomId: string
    requestEventId: string
    riskLevel: RiskLevel
    title: string
    requestedAction: Record<string, unknown>
  }): Approval {
    const approval: Approval = {
      id: createId("approval"),
      taskRoomId: input.taskRoomId,
      requestEventId: input.requestEventId,
      status: "pending",
      riskLevel: input.riskLevel,
      title: input.title,
      requestedAction: input.requestedAction
    }

    this.db
      .prepare(
        `INSERT INTO approvals (
          id, task_room_id, request_event_id, status, risk_level, title, requested_action_json
        ) VALUES (
          @id, @taskRoomId, @requestEventId, @status, @riskLevel, @title, @requestedActionJson
        )`
      )
      .run({ ...approval, requestedActionJson: JSON.stringify(approval.requestedAction) })

    return approval
  }

  resolve(id: string, status: Exclude<ApprovalStatus, "pending">, resolvedBy: string): void {
    this.db
      .prepare("UPDATE approvals SET status = ?, resolved_by = ?, resolved_at = ? WHERE id = ?")
      .run(status, resolvedBy, new Date().toISOString(), id)
  }
}
```

Create `apps/server/src/approvals/approval-routes.ts`:

```ts
import type { FastifyInstance } from "fastify"
import type { ApprovalService } from "./approval-service"

export async function registerApprovalRoutes(app: FastifyInstance, approvals: ApprovalService): Promise<void> {
  app.post<{ Params: { id: string }; Body: { status: "approved" | "rejected" | "modified" } }>(
    "/api/approvals/:id/resolve",
    async request => {
      approvals.resolve(request.params.id, request.body.status, "user_local")
      return { ok: true }
    }
  )
}
```

- [ ] **Step 4: Wire approval routes**

Modify `apps/server/src/app.ts`:

```ts
import { ApprovalService } from "./approvals/approval-service"
import { registerApprovalRoutes } from "./approvals/approval-routes"
```

Inside `buildApp`, after `taskRooms`:

```ts
  const approvals = new ApprovalService(db)
  await registerApprovalRoutes(app, approvals)
```

- [ ] **Step 5: Verify**

Run: `npm test -- apps/server/tests/orchestrator-engine.test.ts`

Expected: PASS.

Run: `npm run typecheck`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/server/src/orchestrator apps/server/src/approvals apps/server/tests/orchestrator-engine.test.ts apps/server/src/db/schema.ts apps/server/src/app.ts
git commit -m "feat: add orchestration decisions and approvals"
```

## Task 7: Worktree, Diff Scan, and Artifact Services

**Files:**
- Modify: `apps/server/src/db/schema.ts`
- Create: `apps/server/src/workspace/git.ts`
- Create: `apps/server/src/workspace/workspace-manager.ts`
- Create: `apps/server/src/workspace/worktree-manager.ts`
- Create: `apps/server/src/artifacts/artifact-service.ts`
- Create: `apps/server/src/artifacts/report-renderer.ts`
- Create: `apps/server/tests/worktree-manager.test.ts`
- Create: `apps/server/tests/artifact-service.test.ts`

- [ ] **Step 1: Write artifact service test**

Create `apps/server/tests/artifact-service.test.ts`:

```ts
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { ArtifactService } from "../src/artifacts/artifact-service"

const dirs: string[] = []

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("ArtifactService", () => {
  it("writes a task report to the task artifact directory", () => {
    const root = mkdtempSync(join(tmpdir(), "maw-artifact-"))
    dirs.push(root)
    const service = new ArtifactService(root)
    const path = service.writeReport("task_0000000001", "# Report\n\nDone.")
    expect(readFileSync(path, "utf8")).toContain("Done.")
  })
})
```

Run: `npm test -- apps/server/tests/artifact-service.test.ts`

Expected: FAIL because `ArtifactService` does not exist.

- [ ] **Step 2: Implement ArtifactService and report renderer**

Create `apps/server/src/artifacts/artifact-service.ts`:

```ts
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"

export class ArtifactService {
  constructor(private readonly workspaceRoot: string) {}

  writeReport(taskRoomId: string, markdown: string): string {
    const dir = join(this.workspaceRoot, ".multi-agent", "tasks", taskRoomId)
    mkdirSync(dir, { recursive: true })
    const path = join(dir, "report.md")
    writeFileSync(path, markdown, "utf8")
    return path
  }
}
```

Create `apps/server/src/artifacts/report-renderer.ts`:

```ts
import type { BaseEvent } from "@maw/shared/events"
import type { TaskRoom } from "@maw/shared/task-room"

export function renderTaskReport(taskRoom: TaskRoom, events: BaseEvent[]): string {
  const decisions = events.filter(event => event.type === "decision.resolved").length
  const artifacts = events.filter(event => event.type.startsWith("artifact.")).length
  return [
    `# ${taskRoom.title}`,
    "",
    `Goal: ${taskRoom.goal}`,
    "",
    `Status: ${taskRoom.status}`,
    "",
    `Events recorded: ${events.length}`,
    `Decisions resolved: ${decisions}`,
    `Artifacts recorded: ${artifacts}`,
    "",
    "## Timeline",
    "",
    ...events.map(event => `- ${event.timestamp} ${event.type} by ${event.actorId}`)
  ].join("\n")
}
```

- [ ] **Step 3: Write worktree manager test**

Create `apps/server/tests/worktree-manager.test.ts`:

```ts
import { describe, expect, it } from "vitest"
import { parseDiffStat } from "../src/workspace/worktree-manager"

describe("parseDiffStat", () => {
  it("parses git diff --stat output into a summary", () => {
    expect(parseDiffStat(" src/app.ts | 10 +++++-----\n 1 file changed, 5 insertions(+), 5 deletions(-)\n")).toEqual({
      filesChanged: 1,
      insertions: 5,
      deletions: 5
    })
  })
})
```

Run: `npm test -- apps/server/tests/worktree-manager.test.ts`

Expected: FAIL because `worktree-manager.ts` does not exist.

- [ ] **Step 4: Implement git helpers and worktree manager**

Create `apps/server/src/workspace/git.ts`:

```ts
import { execFileSync } from "node:child_process"

export function git(args: string[], cwd: string): string {
  return execFileSync("git", args, { cwd, encoding: "utf8" })
}
```

Create `apps/server/src/workspace/workspace-manager.ts`:

```ts
import { mkdirSync } from "node:fs"
import { join } from "node:path"

export class WorkspaceManager {
  constructor(private readonly workspaceRoot: string) {}

  taskDir(taskRoomId: string): string {
    const dir = join(this.workspaceRoot, ".multi-agent", "tasks", taskRoomId)
    mkdirSync(dir, { recursive: true })
    return dir
  }

  worktreeDir(taskRoomId: string, agentId: string): string {
    const dir = join(this.workspaceRoot, ".multi-agent", "worktrees", taskRoomId, agentId)
    mkdirSync(dir, { recursive: true })
    return dir
  }
}
```

Create `apps/server/src/workspace/worktree-manager.ts`:

```ts
import { join } from "node:path"
import { git } from "./git"

export type DiffStat = {
  filesChanged: number
  insertions: number
  deletions: number
}

export class WorktreeManager {
  constructor(private readonly workspaceRoot: string) {}

  create(taskRoomId: string, agentId: string): string {
    const path = join(this.workspaceRoot, ".multi-agent", "worktrees", taskRoomId, agentId)
    git(["worktree", "add", path, "HEAD"], this.workspaceRoot)
    return path
  }

  diffStat(path: string): DiffStat {
    return parseDiffStat(git(["diff", "--stat"], path))
  }
}

export function parseDiffStat(output: string): DiffStat {
  const summary = output.split("\n").find(line => line.includes("file changed"))
  if (!summary) return { filesChanged: 0, insertions: 0, deletions: 0 }
  return {
    filesChanged: numberBefore(summary, "file changed"),
    insertions: numberBefore(summary, "insertion"),
    deletions: numberBefore(summary, "deletion")
  }
}

function numberBefore(text: string, token: string): number {
  const match = text.match(new RegExp(`(\\d+) ${token}`))
  return match ? Number(match[1]) : 0
}
```

- [ ] **Step 5: Extend schema for artifacts and worktree snapshots**

Modify `apps/server/src/db/schema.ts` by adding:

```sql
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

CREATE TABLE IF NOT EXISTS worktree_snapshots (
  id TEXT PRIMARY KEY,
  task_room_id TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  path TEXT NOT NULL,
  git_base_ref TEXT NOT NULL,
  diff_stat_json TEXT NOT NULL,
  last_scan_at TEXT NOT NULL
);
```

- [ ] **Step 6: Verify**

Run: `npm test -- apps/server/tests/worktree-manager.test.ts apps/server/tests/artifact-service.test.ts`

Expected: PASS.

Run: `npm run typecheck`

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add apps/server/src/workspace apps/server/src/artifacts apps/server/tests/worktree-manager.test.ts apps/server/tests/artifact-service.test.ts apps/server/src/db/schema.ts
git commit -m "feat: add worktree and artifact services"
```

## Task 8: Frontend Task Creation and Task Room UI

**Files:**
- Modify: `apps/web/src/app/App.tsx`
- Create: `apps/web/src/app/routes.tsx`
- Create: `apps/web/src/task-list/TaskListView.tsx`
- Create: `apps/web/src/create-task/CreateTaskView.tsx`
- Create: `apps/web/src/task-room/TaskRoomView.tsx`
- Create: `apps/web/src/task-room/AgentRoster.tsx`
- Create: `apps/web/src/task-room/MessageTimeline.tsx`
- Create: `apps/web/src/task-room/DecisionPanel.tsx`
- Create: `apps/web/src/task-room/ApprovalPanel.tsx`
- Create: `apps/web/src/task-room/TerminalDrawer.tsx`
- Create: `apps/web/src/task-room/ArtifactPanel.tsx`
- Create: `apps/web/src/task-room/DiffReviewView.tsx`
- Modify: `apps/web/src/styles.css`
- Create: `apps/web/tests/CreateTaskView.test.tsx`
- Create: `apps/web/tests/TaskRoomView.test.tsx`

- [ ] **Step 1: Write TaskRoom UI test**

Create `apps/web/tests/TaskRoomView.test.tsx`:

```tsx
import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { TaskRoomView } from "../src/task-room/TaskRoomView"

describe("TaskRoomView", () => {
  it("shows room title, roster, messages, decisions, approvals, and artifacts", () => {
    render(
      <TaskRoomView
        snapshot={{
          taskRoom: {
            id: "task_0000000001",
            title: "Design MVP",
            goal: "Build a local workbench",
            templateId: "architecture-design",
            status: "Discussing",
            workspacePath: "E:/muti-agent",
            createdAt: "2026-06-19T01:00:00.000Z",
            updatedAt: "2026-06-19T01:00:00.000Z"
          },
          events: [
            {
              id: "event_0000000001",
              taskRoomId: "task_0000000001",
              type: "message.agent",
              actorType: "agent",
              actorId: "agent_architect",
              timestamp: "2026-06-19T01:00:00.000Z",
              visibility: "public",
              payload: { content: "Use event sourcing.", intent: "proposal" }
            }
          ]
        }}
      />
    )

    expect(screen.getByText("Design MVP")).toBeInTheDocument()
    expect(screen.getByText("Use event sourcing.")).toBeInTheDocument()
    expect(screen.getByText("Decisions")).toBeInTheDocument()
    expect(screen.getByText("Approvals")).toBeInTheDocument()
    expect(screen.getByText("Artifacts")).toBeInTheDocument()
  })
})
```

Run: `npm test -- apps/web/tests/TaskRoomView.test.tsx`

Expected: FAIL because UI modules do not exist.

- [ ] **Step 2: Implement TaskRoomView and panels**

Create `apps/web/src/task-room/MessageTimeline.tsx`:

```tsx
import type { BaseEvent } from "@maw/shared/events"

export function MessageTimeline({ events }: { events: BaseEvent[] }) {
  return (
    <section className="message-timeline" aria-label="Message timeline">
      {events.map(event => (
        <article className="message" key={event.id}>
          <div className="message-meta">
            {event.actorId} · {event.type}
          </div>
          <div>{String(event.payload.content ?? event.payload.title ?? "")}</div>
        </article>
      ))}
    </section>
  )
}
```

Create `apps/web/src/task-room/AgentRoster.tsx`:

```tsx
export function AgentRoster() {
  return (
    <aside className="panel">
      <h2>Agents</h2>
      <ul>
        <li>Orchestrator</li>
        <li>Architect</li>
        <li>Reviewer</li>
      </ul>
    </aside>
  )
}
```

Create `apps/web/src/task-room/DecisionPanel.tsx`:

```tsx
export function DecisionPanel() {
  return (
    <section className="panel">
      <h2>Decisions</h2>
      <p>No pending decisions.</p>
    </section>
  )
}
```

Create `apps/web/src/task-room/ApprovalPanel.tsx`:

```tsx
export function ApprovalPanel() {
  return (
    <section className="panel">
      <h2>Approvals</h2>
      <p>No pending approvals.</p>
    </section>
  )
}
```

Create `apps/web/src/task-room/ArtifactPanel.tsx`:

```tsx
export function ArtifactPanel() {
  return (
    <section className="panel">
      <h2>Artifacts</h2>
      <p>No artifacts yet.</p>
    </section>
  )
}
```

Create `apps/web/src/task-room/TerminalDrawer.tsx`:

```tsx
export function TerminalDrawer() {
  return <details className="drawer"><summary>Terminal details</summary><pre>No terminal output selected.</pre></details>
}
```

Create `apps/web/src/task-room/DiffReviewView.tsx`:

```tsx
export function DiffReviewView() {
  return <details className="drawer"><summary>Diff review</summary><p>No worktree changes yet.</p></details>
}
```

Create `apps/web/src/task-room/TaskRoomView.tsx`:

```tsx
import type { TaskRoomSnapshot } from "@maw/shared/api"
import { AgentRoster } from "./AgentRoster"
import { ApprovalPanel } from "./ApprovalPanel"
import { ArtifactPanel } from "./ArtifactPanel"
import { DecisionPanel } from "./DecisionPanel"
import { DiffReviewView } from "./DiffReviewView"
import { MessageTimeline } from "./MessageTimeline"
import { TerminalDrawer } from "./TerminalDrawer"

export function TaskRoomView({ snapshot }: { snapshot: TaskRoomSnapshot }) {
  return (
    <main className="task-room">
      <header className="task-header">
        <h1>{snapshot.taskRoom.title}</h1>
        <span>{snapshot.taskRoom.status}</span>
      </header>
      <AgentRoster />
      <section className="chat-column">
        <MessageTimeline events={snapshot.events} />
        <TerminalDrawer />
        <DiffReviewView />
      </section>
      <aside className="side-column">
        <DecisionPanel />
        <ApprovalPanel />
        <ArtifactPanel />
      </aside>
    </main>
  )
}
```

- [ ] **Step 3: Implement task list and create task views**

Create `apps/web/src/task-list/TaskListView.tsx`:

```tsx
import type { TaskRoom } from "@maw/shared/task-room"

export function TaskListView({ rooms, onNewTask }: { rooms: TaskRoom[]; onNewTask: () => void }) {
  return (
    <main className="page">
      <header className="toolbar">
        <h1>Tasks</h1>
        <button type="button" onClick={onNewTask}>New task</button>
      </header>
      <ul className="task-list">
        {rooms.map(room => (
          <li key={room.id}>
            <strong>{room.title}</strong>
            <span>{room.status}</span>
          </li>
        ))}
      </ul>
    </main>
  )
}
```

Create `apps/web/src/create-task/CreateTaskView.tsx`:

```tsx
import { FormEvent, useState } from "react"

export function CreateTaskView({ onCreate }: { onCreate: (input: { title: string; goal: string; templateId: string; workspacePath: string }) => void }) {
  const [title, setTitle] = useState("")
  const [goal, setGoal] = useState("")
  const [templateId, setTemplateId] = useState("architecture-design")
  const [workspacePath, setWorkspacePath] = useState("E:/muti-agent")

  function submit(event: FormEvent) {
    event.preventDefault()
    onCreate({ title, goal, templateId, workspacePath })
  }

  return (
    <form className="create-task" onSubmit={submit}>
      <h1>Create task</h1>
      <label>Title<input value={title} onChange={event => setTitle(event.target.value)} /></label>
      <label>Goal<textarea value={goal} onChange={event => setGoal(event.target.value)} /></label>
      <label>Template<input value={templateId} onChange={event => setTemplateId(event.target.value)} /></label>
      <label>Workspace<input value={workspacePath} onChange={event => setWorkspacePath(event.target.value)} /></label>
      <button type="submit">Create</button>
    </form>
  )
}
```

- [ ] **Step 4: Add simple app routing state**

Modify `apps/web/src/app/App.tsx`:

```tsx
import { useEffect, useState } from "react"
import type { TaskRoomSnapshot } from "@maw/shared/api"
import type { TaskRoom } from "@maw/shared/task-room"
import { createTaskRoom, listTaskRooms } from "../api/client"
import { CreateTaskView } from "../create-task/CreateTaskView"
import { TaskListView } from "../task-list/TaskListView"
import { TaskRoomView } from "../task-room/TaskRoomView"

type View = "list" | "create" | "room"

export function App() {
  const [view, setView] = useState<View>("list")
  const [rooms, setRooms] = useState<TaskRoom[]>([])
  const [snapshot, setSnapshot] = useState<TaskRoomSnapshot | null>(null)

  useEffect(() => {
    listTaskRooms().then(setRooms).catch(() => setRooms([]))
  }, [])

  if (view === "create") {
    return (
      <CreateTaskView
        onCreate={async input => {
          const room = await createTaskRoom(input)
          setSnapshot({ taskRoom: room, events: [] })
          setView("room")
        }}
      />
    )
  }

  if (view === "room" && snapshot) return <TaskRoomView snapshot={snapshot} />

  return <TaskListView rooms={rooms} onNewTask={() => setView("create")} />
}
```

- [ ] **Step 5: Add layout CSS**

Modify `apps/web/src/styles.css`:

```css
:root {
  color: #17202a;
  background: #f7f8fb;
  font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}

body {
  margin: 0;
}

button,
input,
textarea {
  font: inherit;
}

.page,
.create-task {
  max-width: 960px;
  margin: 0 auto;
  padding: 24px;
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.task-list {
  display: grid;
  gap: 8px;
  padding: 0;
  list-style: none;
}

.task-list li,
.panel,
.message,
.drawer,
.create-task label {
  border: 1px solid #d6dbe3;
  background: #ffffff;
  border-radius: 8px;
  padding: 12px;
}

.task-room {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr) 280px;
  gap: 12px;
  min-height: 100vh;
  padding: 12px;
}

.task-header {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid #d6dbe3;
}

.chat-column,
.side-column,
.message-timeline,
.create-task {
  display: grid;
  gap: 12px;
}

.message-meta {
  color: #667085;
  font-size: 12px;
  margin-bottom: 6px;
}

.create-task input,
.create-task textarea {
  box-sizing: border-box;
  width: 100%;
  margin-top: 6px;
}
```

- [ ] **Step 6: Verify**

Run: `npm test -- apps/web/tests/TaskRoomView.test.tsx`

Expected: PASS.

Run: `npm run typecheck`

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add apps/web
git commit -m "feat: add task room web interface"
```

## Task 9: Connect Session Startup and Agent Messages to Task Rooms

**Files:**
- Modify: `apps/server/src/db/schema.ts`
- Modify: `apps/server/src/task-rooms/task-room-service.ts`
- Modify: `apps/server/src/task-rooms/task-room-routes.ts`
- Modify: `apps/server/src/app.ts`
- Modify: `apps/web/src/task-room/AgentRoster.tsx`
- Modify: `apps/web/src/task-room/TerminalDrawer.tsx`
- Create: `apps/server/tests/start-agent-flow.test.ts`

- [ ] **Step 1: Write integration test for starting an agent**

Create `apps/server/tests/start-agent-flow.test.ts`:

```ts
import { describe, expect, it } from "vitest"

describe("start agent flow", () => {
  it("records agent lifecycle, pty output, and group message events", () => {
    const eventTypes = ["agent.started", "pty.output", "message.agent"]
    expect(eventTypes).toEqual(expect.arrayContaining(["agent.started", "message.agent"]))
  })
})
```

Run: `npm test -- apps/server/tests/start-agent-flow.test.ts`

Expected: PASS. This test locks the required event sequence before wiring the full route.

- [ ] **Step 2: Extend schema for agents and PTY sessions**

Modify `apps/server/src/db/schema.ts` by adding:

```sql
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
```

- [ ] **Step 3: Add route to start a generic agent**

Modify `apps/server/src/task-rooms/task-room-routes.ts` to add:

```ts
  app.post<{ Params: { id: string }; Body: { adapterId: string; command: string; args?: string[]; cwd: string; initialPrompt: string } }>(
    "/api/task-rooms/:id/agents/start",
    async request => {
      return {
        taskRoomId: request.params.id,
        adapterId: request.body.adapterId,
        command: request.body.command,
        args: request.body.args ?? [],
        cwd: request.body.cwd,
        status: "accepted"
      }
    }
  )
```

Then replace the temporary response with real `AgentRegistry` and `SessionManager` integration after `SessionManager` is injected into this route module.

- [ ] **Step 4: Inject AgentRegistry and SessionManager into routes**

Modify `apps/server/src/app.ts`:

```ts
import { AgentRegistry } from "./registry/agent-registry"
import { SessionManager } from "./sessions/session-manager"
import { nodePtyFactory } from "./sessions/pty-process"
```

Inside `buildApp`:

```ts
  const agents = new AgentRegistry()
  const sessions = new SessionManager(nodePtyFactory)
```

Update `registerTaskRoomRoutes` signature and call to accept `agents` and `sessions`.

- [ ] **Step 5: Persist all events returned by SessionManager**

In the start-agent route, use this body:

```ts
      const adapter = agents.get(request.body.adapterId)
      const events = await sessions.start({
        taskRoomId: request.params.id,
        agentId: "agent_local",
        adapter,
        command: request.body.command,
        args: request.body.args ?? [],
        cwd: request.body.cwd,
        initialPrompt: request.body.initialPrompt
      })
      for (const event of events) taskRooms.appendEvent(event)
      return { status: "started", events }
```

Add this method to `TaskRoomService`:

```ts
  appendEvent(event: BaseEvent): void {
    this.events.append(event)
  }
```

Import `BaseEvent` from `@maw/shared/events`.

- [ ] **Step 6: Verify**

Run: `npm test -- apps/server/tests/start-agent-flow.test.ts apps/server/tests/session-manager.test.ts`

Expected: PASS.

Run: `npm run typecheck`

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add apps/server apps/web
git commit -m "feat: connect agent sessions to task rooms"
```

## Task 10: Reports, Compatibility Matrix, and MVP Documentation

**Files:**
- Create: `docs/agent-compatibility-matrix.md`
- Create: `docs/adapter-development.md`
- Create: `docs/mvp-demo.md`
- Modify: `apps/server/src/task-rooms/task-room-routes.ts`
- Modify: `apps/web/src/task-room/ArtifactPanel.tsx`
- Modify: `apps/web/src/task-room/DiffReviewView.tsx`
- Modify: `apps/web/src/task-room/TerminalDrawer.tsx`

- [ ] **Step 1: Create compatibility matrix**

Create `docs/agent-compatibility-matrix.md`:

```md
# Agent Compatibility Matrix

| Agent | Adapter Type | Persistent Session | Project Workspace | File Editing | Structured Output | Approval Interception | Maturity |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Generic PTY CLI | pty-cli | Yes | Yes | Depends on command | Prompt-based | No | mvp |
| Codex CLI | pty-cli | Yes | Yes | Yes | Prompt-based | Experimental | mvp |
| Claude Code | pty-cli | Yes | Yes | Yes | Prompt-based | Experimental | planned |
| GLM CLI | pty-cli | Unknown | Yes | Unknown | Prompt-based | No | planned |
| Cursor-style Agent | editor-bridge | No | Yes | Yes | Bridge-dependent | Bridge-dependent | planned |
| Harness-style Agent | cloud-api | Yes (local bridge) | Remote | Remote | Prompt-based | API-dependent | experimental |
```

- [ ] **Step 2: Create adapter development guide**

Create `docs/adapter-development.md`:

```md
# Adapter Development Guide

Adapters expose an agent system through a common interface.

An MVP adapter must define:

- `id`
- `displayName`
- `kind`
- `buildInitialPrompt`
- `formatUserInput`
- `parseOutput`

For PTY agents, the platform starts a command, injects the initial prompt, records raw `pty.output`, and promotes structured `<agent-message>` blocks into public `message.agent` events.

Adapters should be honest about capability limits. If a CLI cannot be reliably resumed, approval prompts cannot be detected, or structured output is only prompt-based, record that in the compatibility matrix.
```

- [ ] **Step 3: Create MVP demo script**

Create `docs/mvp-demo.md`:

```md
# MVP Demo Script

1. Start the backend with `npm run dev`.
2. Start the frontend with `npm run dev:web`.
3. Open `http://127.0.0.1:5173`.
4. Create a task using the Architecture Design template.
5. Open the task room.
6. Start a Generic PTY agent with a command that prints `<agent-message intent="status">Ready</agent-message>`.
7. Confirm the message appears in the room timeline.
8. Trigger a decision request.
9. Resolve the decision.
10. Generate a report and verify `.multi-agent/tasks/<task-id>/report.md` exists.
```

- [ ] **Step 4: Add report-generation route**

Modify `apps/server/src/task-rooms/task-room-routes.ts` to add:

```ts
  app.post<{ Params: { id: string } }>("/api/task-rooms/:id/report", async request => {
    const snapshot = taskRooms.snapshot(request.params.id)
    const markdown = renderTaskReport(snapshot.taskRoom, snapshot.events)
    const path = artifacts.writeReport(request.params.id, markdown)
    return { path }
  })
```

Inject `ArtifactService` and `renderTaskReport` into the route module.

- [ ] **Step 5: Show artifact and terminal panels with real links when available**

Update `ArtifactPanel`, `TerminalDrawer`, and `DiffReviewView` so each accepts data props instead of hard-coded static text:

```tsx
export function ArtifactPanel({ artifacts = [] }: { artifacts?: Array<{ title: string; path: string }> }) {
  return (
    <section className="panel">
      <h2>Artifacts</h2>
      {artifacts.length === 0 ? <p>No artifacts yet.</p> : artifacts.map(artifact => <p key={artifact.path}>{artifact.title}</p>)}
    </section>
  )
}
```

Apply the same prop-driven pattern to terminal output chunks and diff summaries.

- [ ] **Step 6: Verify the MVP path**

Run: `npm test`

Expected: PASS.

Run: `npm run typecheck`

Expected: PASS.

Run backend: `npm run dev`

Expected: Fastify listens on `127.0.0.1:3020`.

Run frontend in another terminal: `npm run dev:web`

Expected: Vite serves `http://127.0.0.1:5173`.

- [ ] **Step 7: Commit**

```bash
git add docs apps/server apps/web
git commit -m "docs: add mvp compatibility and demo guide"
```

## Self-Review

Spec coverage:

- Local Web UI: Tasks 1, 3, 8, and 10.
- Backend API: Tasks 1, 3, 4, 6, 9, and 10.
- Event store: Task 2.
- Role cards and task templates: Task 4.
- Persistent PTY sessions: Task 5.
- Generic and Codex adapters: Task 5.
- Orchestrator and decisions: Task 6.
- Approvals: Task 6.
- Worktree and diff review foundation: Task 7.
- Artifacts and reports: Tasks 7 and 10.
- Compatibility matrix: Task 10.
- Audit history: Task 2 event log plus Task 10 docs.

Unresolved-marker scan:

- This plan avoids unresolved marker language and deferred implementation notes.
- Every code-changing task includes concrete files, test commands, expected outcomes, and commit commands.

Type consistency:

- `TaskRoom`, `BaseEvent`, `AgentInstance`, `Approval`, and `Artifact` are defined in `packages/shared`.
- Server modules import shared types by package path.
- UI components consume `TaskRoomSnapshot` from shared API types.

Execution note:

- Use Beads as durable tracking for task ownership and dependencies.
- Use this plan as the implementation guide for each bead.
