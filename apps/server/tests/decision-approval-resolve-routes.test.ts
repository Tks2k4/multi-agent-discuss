import type { BaseEvent } from "@maw/shared/events"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import { buildApp } from "../src/app"
import { ApprovalService } from "../src/approvals/approval-service"
import { openDatabase } from "../src/db/connection"
import { migrate } from "../src/db/migrations"
import { EventStore } from "../src/events/event-store"
import { OrchestratorEngine } from "../src/orchestrator/orchestrator-engine"
import { SseBroker } from "../src/realtime/sse-broker"
import { TaskRoomService } from "../src/task-rooms/task-room-service"

const dirs: string[] = []
const apps: Array<{ close(): Promise<void> }> = []

function seedRoomState() {
  const dir = mkdtempSync(join(tmpdir(), "maw-resolve-routes-"))
  dirs.push(dir)
  const dbPath = join(dir, "app.db")
  const db = openDatabase(dbPath)
  migrate(db)
  const taskRooms = new TaskRoomService(db, new EventStore(db))
  const approvals = new ApprovalService(db)
  const room = taskRooms.create({
    title: "Resolve room gates",
    goal: "Record user decisions and approvals",
    templateId: "code-implementation",
    workspacePath: dir
  })
  const decision = new OrchestratorEngine().requestExecutionDecision({
    taskRoomId: room.id,
    reason: "Implementation requires user approval."
  })
  taskRooms.appendEvent(decision)
  const approvalRequest: BaseEvent = {
    id: "event_approval_request",
    taskRoomId: room.id,
    type: "approval.requested",
    actorType: "system",
    actorId: "approval-policy",
    timestamp: "2026-06-21T00:00:00.000Z",
    visibility: "public",
    payload: { title: "Install dependency" }
  }
  taskRooms.appendEvent(approvalRequest)
  const approval = approvals.request({
    taskRoomId: room.id,
    requestEventId: approvalRequest.id,
    riskLevel: "medium",
    title: "Install dependency",
    requestedAction: { command: "npm install" }
  })
  db.close()
  return { dbPath, room, decision, approval }
}

afterEach(async () => {
  vi.restoreAllMocks()
  for (const app of apps.splice(0)) await app.close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("decision and approval resolve routes", () => {
  it("resolves a requested decision, persists it, and publishes it to SSE", async () => {
    const { dbPath, room, decision } = seedRoomState()
    const publish = vi.spyOn(SseBroker.prototype, "publish")
    const app = await buildApp({ dbPath, logger: false })
    apps.push(app)

    const response = await app.inject({
      method: "POST",
      url: `/api/task-rooms/${room.id}/decisions/${decision.id}/resolve`,
      payload: { selectedOptionId: "approve_execution" }
    })

    expect(response.statusCode).toBe(200)
    expect(response.json().event).toEqual(
      expect.objectContaining({
        taskRoomId: room.id,
        type: "decision.resolved",
        actorType: "user",
        actorId: "user_local",
        causationId: decision.id,
        payload: expect.objectContaining({
          requestEventId: decision.id,
          selectedOptionId: "approve_execution",
          resolvedBy: "user_local"
        })
      })
    )

    const state = await app.inject({ method: "GET", url: `/api/task-rooms/${room.id}/state` })
    expect(state.json().decisions).toEqual([
      expect.objectContaining({
        requestEventId: decision.id,
        status: "resolved",
        selectedOptionId: "approve_execution"
      })
    ])
    expect(publish).toHaveBeenCalledWith(expect.objectContaining({ type: "decision.resolved" }))
  })

  it("resolves a room approval, persists it, and publishes an approval event", async () => {
    const { dbPath, room, approval } = seedRoomState()
    const publish = vi.spyOn(SseBroker.prototype, "publish")
    const app = await buildApp({ dbPath, logger: false })
    apps.push(app)

    const response = await app.inject({
      method: "POST",
      url: `/api/task-rooms/${room.id}/approvals/${approval.id}/resolve`,
      payload: { status: "approved" }
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      approval: expect.objectContaining({ id: approval.id, taskRoomId: room.id, status: "approved" }),
      event: expect.objectContaining({
        taskRoomId: room.id,
        type: "approval.resolved",
        causationId: approval.requestEventId,
        payload: expect.objectContaining({
          approvalId: approval.id,
          requestEventId: approval.requestEventId,
          status: "approved",
          resolvedBy: "user_local"
        })
      })
    })

    const state = await app.inject({ method: "GET", url: `/api/task-rooms/${room.id}/state` })
    expect(state.json().approvals).toEqual([
      expect.objectContaining({ id: approval.id, status: "approved", resolvedBy: "user_local" })
    ])
    expect(state.json().events.map((event: BaseEvent) => event.type)).toContain("approval.resolved")
    expect(publish).toHaveBeenCalledWith(expect.objectContaining({ type: "approval.resolved" }))
  })

  it("rejects unknown decisions, invalid options, and approvals from another room", async () => {
    const { dbPath, room, decision, approval } = seedRoomState()
    const app = await buildApp({ dbPath, logger: false })
    apps.push(app)

    const missingDecision = await app.inject({
      method: "POST",
      url: `/api/task-rooms/${room.id}/decisions/event_missing/resolve`,
      payload: { selectedOptionId: "approve_execution" }
    })
    expect(missingDecision.statusCode).toBe(404)

    const invalidOption = await app.inject({
      method: "POST",
      url: `/api/task-rooms/${room.id}/decisions/${decision.id}/resolve`,
      payload: { selectedOptionId: "not_an_option" }
    })
    expect(invalidOption.statusCode).toBe(400)

    const wrongRoom = await app.inject({
      method: "POST",
      url: `/api/task-rooms/task_other/approvals/${approval.id}/resolve`,
      payload: { status: "rejected" }
    })
    expect(wrongRoom.statusCode).toBe(404)
  })
})
