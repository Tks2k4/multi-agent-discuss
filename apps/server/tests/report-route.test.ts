import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { buildApp } from "../src/app"

const dirs: string[] = []
const apps: Array<{ close(): Promise<void> }> = []

async function testApp() {
  const dir = mkdtempSync(join(tmpdir(), "maw-report-route-"))
  dirs.push(dir)
  const app = await buildApp({ dbPath: join(dir, "app.db"), logger: false, workspaceRoot: dir })
  apps.push(app)
  return { app, dir }
}

afterEach(async () => {
  for (const app of apps.splice(0)) await app.close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("report route", () => {
  it("writes a Markdown report artifact for a task room", async () => {
    const { app, dir } = await testApp()

    const created = await app.inject({
      method: "POST",
      url: "/api/task-rooms",
      payload: {
        title: "Reportable task",
        goal: "Capture the MVP conversation",
        templateId: "architecture-design",
        workspacePath: dir
      }
    })
    const room = created.json()

    const report = await app.inject({ method: "POST", url: `/api/task-rooms/${room.id}/report` })

    expect(report.statusCode).toBe(200)
    const body = report.json()
    expect(body.path).toContain(join(".multi-agent", "tasks", room.id, "report.md"))
    expect(existsSync(body.path)).toBe(true)
    const markdown = readFileSync(body.path, "utf8")
    expect(markdown).toContain("# Reportable task")
    expect(markdown).toContain("Goal: Capture the MVP conversation")
    expect(markdown).toContain("Events recorded:")
  })
})
