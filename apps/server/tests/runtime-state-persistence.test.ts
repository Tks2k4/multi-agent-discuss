import type { BaseEvent } from "@maw/shared/events"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import type { AppDatabase } from "../src/db/connection"
import { openDatabase } from "../src/db/connection"
import { migrate } from "../src/db/migrations"
import { EventStore } from "../src/events/event-store"
import { TaskRoomService } from "../src/task-rooms/task-room-service"

const dirs: string[] = []
const dbs: AppDatabase[] = []

function createService() {
  const dir = mkdtempSync(join(tmpdir(), "maw-runtime-state-"))
  dirs.push(dir)
  const db = openDatabase(join(dir, "app.db"))
  dbs.push(db)
  migrate(db)
  return { db, service: new TaskRoomService(db, new EventStore(db)) }
}

afterEach(() => {
  for (const db of dbs.splice(0)) db.close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function event(type: BaseEvent["type"], timestamp: string, payload: Record<string, unknown>): BaseEvent {
  return {
    id: `event_${type}_${timestamp}`,
    taskRoomId: "task_1",
    type,
    actorType: "system",
    actorId: "test",
    timestamp,
    visibility: "public",
    payload
  }
}

describe("runtime state persistence", () => {
  it("persists started, input, output, and stopped session state", () => {
    const { db, service } = createService()

    service.appendEvent(
      event("agent.started", "2026-06-20T00:00:00.000Z", {
        agentId: "agent_1",
        sessionId: "pty_1",
        adapterId: "codex-cli",
        roleId: "reviewer",
        displayName: "Reviewer",
        command: "C:\\Tools\\codex.exe",
        args: ["--full-auto"],
        cwd: "E:\\repo",
        worktreePath: "E:\\repo\\.worktrees\\agent_1"
      })
    )

    expect(db.prepare("SELECT * FROM agents WHERE id = ?").get("agent_1")).toMatchObject({
      id: "agent_1",
      task_room_id: "task_1",
      adapter_id: "codex-cli",
      role_id: "reviewer",
      display_name: "Reviewer",
      status: "ready",
      worktree_path: "E:\\repo\\.worktrees\\agent_1",
      pty_session_id: "pty_1",
      created_at: "2026-06-20T00:00:00.000Z",
      updated_at: "2026-06-20T00:00:00.000Z"
    })
    expect(db.prepare("SELECT * FROM pty_sessions WHERE id = ?").get("pty_1")).toMatchObject({
      id: "pty_1",
      task_room_id: "task_1",
      agent_id: "agent_1",
      adapter_id: "codex-cli",
      command_json: JSON.stringify({ command: "C:\\Tools\\codex.exe", args: ["--full-auto"] }),
      cwd: "E:\\repo",
      status: "running",
      started_at: "2026-06-20T00:00:00.000Z",
      stopped_at: null,
      last_output_at: null
    })

    service.appendEvent(
      event("message.user", "2026-06-20T00:00:01.000Z", {
        agentId: "agent_1",
        sessionId: "pty_1",
        content: "Continue"
      })
    )
    expect(db.prepare("SELECT status, updated_at FROM agents WHERE id = ?").get("agent_1")).toEqual({
      status: "busy",
      updated_at: "2026-06-20T00:00:01.000Z"
    })
    expect(db.prepare("SELECT status FROM pty_sessions WHERE id = ?").get("pty_1")).toEqual({
      status: "running"
    })

    service.appendEvent(
      event("pty.output", "2026-06-20T00:00:02.000Z", {
        agentId: "agent_1",
        sessionId: "pty_1",
        chunk: "output"
      })
    )
    expect(db.prepare("SELECT last_output_at FROM pty_sessions WHERE id = ?").get("pty_1")).toEqual({
      last_output_at: "2026-06-20T00:00:02.000Z"
    })

    service.appendEvent(
      event("agent.stopped", "2026-06-20T00:00:03.000Z", {
        agentId: "agent_1",
        sessionId: "pty_1",
        reason: "requested"
      })
    )
    expect(db.prepare("SELECT status, updated_at FROM agents WHERE id = ?").get("agent_1")).toEqual({
      status: "stopped",
      updated_at: "2026-06-20T00:00:03.000Z"
    })
    expect(db.prepare("SELECT status, stopped_at FROM pty_sessions WHERE id = ?").get("pty_1")).toEqual({
      status: "stopped",
      stopped_at: "2026-06-20T00:00:03.000Z"
    })
  })

  it("recovers stale running sessions as stopped after a restart", () => {
    const { db, service } = createService()

    service.appendEvent(
      event("agent.started", "2026-06-20T00:00:00.000Z", {
        agentId: "agent_1",
        sessionId: "pty_1",
        adapterId: "generic-pty",
        roleId: "implementer",
        displayName: "Implementer",
        command: "fake-agent",
        args: [],
        cwd: "E:\\repo"
      })
    )

    const recovered = service.recoverStaleSessions()

    expect(recovered).toHaveLength(1)
    expect(recovered[0]?.type).toBe("agent.stopped")
    expect(recovered[0]?.payload).toMatchObject({ agentId: "agent_1", sessionId: "pty_1", reason: "crash" })
    expect(db.prepare("SELECT status, stopped_at FROM pty_sessions WHERE id = ?").get("pty_1")).toMatchObject({
      status: "stopped",
      stopped_at: expect.any(String)
    })
    expect(db.prepare("SELECT status FROM agents WHERE id = ?").get("agent_1")).toEqual({
      status: "stopped"
    })
  })

  it("returns no recovery events when there are no stale running sessions", () => {
    const { service } = createService()
    expect(service.recoverStaleSessions()).toEqual([])
  })
})
