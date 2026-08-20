import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { buildApp } from "../src/app"

const dirs: string[] = []
const apps: Array<{ close(): Promise<void> }> = []

async function testApp() {
  const dir = mkdtempSync(join(tmpdir(), "maw-api-"))
  dirs.push(dir)
  const app = await buildApp({ dbPath: join(dir, "app.db"), logger: false })
  apps.push(app)
  return app
}

afterEach(async () => {
  for (const app of apps.splice(0)) await app.close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("task room routes", () => {
  it("exposes a health endpoint", async () => {
    const app = await testApp()
    const res = await app.inject({ method: "GET", url: "/api/health" })
    expect(res.statusCode).toBe(200)
    expect(res.json()).toMatchObject({ status: "ok" })
  })

  it("creates, lists, snapshots, and accepts SSE subscriptions", async () => {
    const app = await testApp()

    const created = await app.inject({
      method: "POST",
      url: "/api/task-rooms",
      payload: {
        title: "Build room API",
        goal: "Make task room state observable",
        templateId: "coding-task",
        workspacePath: "E:/muti-agent"
      }
    })

    expect(created.statusCode).toBe(200)
    const room = created.json()
    expect(room.status).toBe("Draft")

    const listed = await app.inject({ method: "GET", url: "/api/task-rooms" })
    expect(listed.statusCode).toBe(200)
    expect(listed.json()).toEqual([room])

    const snapshot = await app.inject({ method: "GET", url: `/api/task-rooms/${room.id}` })
    expect(snapshot.statusCode).toBe(200)
    expect(snapshot.json().events[0].type).toBe("task.created")

    const exported = await app.inject({ method: "GET", url: `/api/task-rooms/${room.id}/export` })
    expect(exported.statusCode).toBe(200)
    expect(exported.json().exportedAt).toEqual(expect.any(String))
    expect(exported.json().events[0].type).toBe("task.created")

    const address = await app.listen({ host: "127.0.0.1", port: 0 })
    const controller = new AbortController()
    const response = await fetch(`${address}/events/task-rooms/${room.id}`, { signal: controller.signal })
    controller.abort()

    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toContain("text/event-stream")
  })
})
