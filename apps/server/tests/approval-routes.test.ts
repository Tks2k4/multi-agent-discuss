import Fastify from "fastify"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { ApprovalService } from "../src/approvals/approval-service"
import { registerApprovalRoutes } from "../src/approvals/approval-routes"
import { openDatabase } from "../src/db/connection"
import { migrate } from "../src/db/migrations"
import { EventStore } from "../src/events/event-store"
import { SseBroker } from "../src/realtime/sse-broker"
import { TaskRoomService } from "../src/task-rooms/task-room-service"

const dirs: string[] = []
const dbs: Array<{ close(): void }> = []
const apps: Array<{ close(): Promise<void> }> = []

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "maw-approval-route-"))
  dirs.push(dir)
  const db = openDatabase(join(dir, "app.db"))
  dbs.push(db)
  migrate(db)
  const approvals = new ApprovalService(db)
  const taskRooms = new TaskRoomService(db, new EventStore(db))
  const sse = new SseBroker()
  const app = Fastify({ logger: false })
  apps.push(app)
  return { app, approvals, taskRooms, sse, dir }
}

afterEach(async () => {
  for (const app of apps.splice(0)) await app.close()
  for (const db of dbs.splice(0)) db.close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("approval routes", () => {
  it("resolves an approval through the API", async () => {
    const { app, approvals, taskRooms, sse, dir } = setup()
    const room = taskRooms.create({
      title: "Approval route",
      goal: "Resolve approval",
      templateId: "code-implementation",
      workspacePath: dir
    })
    await registerApprovalRoutes(app, approvals, taskRooms, sse)
    const approval = approvals.request({
      taskRoomId: room.id,
      requestEventId: "event_0000000001",
      riskLevel: "medium",
      title: "Start worktree task",
      requestedAction: { action: "start-agent" }
    })

    const response = await app.inject({
      method: "POST",
      url: `/api/approvals/${approval.id}/resolve`,
      payload: { status: "rejected" }
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ ok: true })
    expect(approvals.get(approval.id)?.status).toBe("rejected")
  })
})
