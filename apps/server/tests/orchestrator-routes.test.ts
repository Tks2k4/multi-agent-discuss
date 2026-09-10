import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { buildApp } from "../src/app"

const dirs: string[] = []
const apps: Array<{ close(): Promise<void> }> = []

afterEach(async () => {
  for (const app of apps.splice(0)) await app.close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("orchestrator decision routes", () => {
  it("requests, projects, and resolves an execution decision", async () => {
    const dir = mkdtempSync(join(tmpdir(), "maw-orch-"))
    dirs.push(dir)
    const app = await buildApp({ dbPath: join(dir, "app.db"), logger: false, workspaceRoot: dir })
    apps.push(app)

    const created = await app.inject({
      method: "POST",
      url: "/api/task-rooms",
      payload: {
        title: "Decision flow",
        goal: "Exercise the orchestrator decision gate",
        templateId: "architecture-design",
        workspacePath: dir
      }
    })
    expect(created.statusCode).toBe(200)
    const room = created.json()

    const requested = await app.inject({
      method: "POST",
      url: `/api/task-rooms/${room.id}/decisions/request`,
      payload: { reason: "Kick off implementation" }
    })
    expect(requested.statusCode).toBe(200)
    const decisionEvent = requested.json().event
    expect(decisionEvent.type).toBe("decision.requested")
    expect(decisionEvent.payload).toMatchObject({
      blocking: true,
      reason: "Kick off implementation",
      requestedBy: "orchestrator"
    })
    expect(decisionEvent.payload.options).toHaveLength(2)

    const state = await app.inject({ method: "GET", url: `/api/task-rooms/${room.id}/state` })
    expect(state.statusCode).toBe(200)
    const pending = state.json().decisions
    expect(pending).toHaveLength(1)
    expect(pending[0]).toMatchObject({ status: "pending", blocking: true, requestEventId: decisionEvent.id })

    const resolved = await app.inject({
      method: "POST",
      url: `/api/task-rooms/${room.id}/decisions/${decisionEvent.id}/resolve`,
      payload: { selectedOptionId: "approve_execution" }
    })
    expect(resolved.statusCode).toBe(200)

    const stateAfter = await app.inject({ method: "GET", url: `/api/task-rooms/${room.id}/state` })
    const resolvedProjection = stateAfter.json().decisions[0]
    expect(resolvedProjection).toMatchObject({
      status: "resolved",
      selectedOptionId: "approve_execution",
      resolvedBy: "user_local"
    })
  })

  it("returns 404 for decisions on a missing room and 400 for unknown options", async () => {
    const dir = mkdtempSync(join(tmpdir(), "maw-orch-404-"))
    dirs.push(dir)
    const app = await buildApp({ dbPath: join(dir, "app.db"), logger: false, workspaceRoot: dir })
    apps.push(app)

    const missing = await app.inject({
      method: "POST",
      url: "/api/task-rooms/task_missing/decisions/request"
    })
    expect(missing.statusCode).toBe(404)

    const created = await app.inject({
      method: "POST",
      url: "/api/task-rooms",
      payload: {
        title: "Decision flow 404",
        goal: "Exercise invalid resolution",
        templateId: "architecture-design",
        workspacePath: dir
      }
    })
    const room = created.json()

    const requested = await app.inject({
      method: "POST",
      url: `/api/task-rooms/${room.id}/decisions/request`
    })
    const decisionEvent = requested.json().event

    const badOption = await app.inject({
      method: "POST",
      url: `/api/task-rooms/${room.id}/decisions/${decisionEvent.id}/resolve`,
      payload: { selectedOptionId: "not_an_option" }
    })
    expect(badOption.statusCode).toBe(400)
  })
})
