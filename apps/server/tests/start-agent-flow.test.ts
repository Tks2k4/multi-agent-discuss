import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { buildApp } from "../src/app"
import { openDatabase } from "../src/db/connection"
import { migrate } from "../src/db/migrations"
import type { PtyFactory } from "../src/sessions/pty-process"

const dirs: string[] = []
const apps: Array<{ close(): Promise<void> }> = []
const dbs: Array<{ close(): void }> = []

function tempDir(prefix: string) {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  dirs.push(dir)
  return dir
}

afterEach(async () => {
  for (const app of apps.splice(0)) await app.close()
  for (const db of dbs.splice(0)) db.close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("start agent flow", () => {
  it("migrates agent and PTY session tables", () => {
    const db = openDatabase(join(tempDir("maw-agent-schema-"), "app.db"))
    dbs.push(db)
    migrate(db)

    const rows = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('agents', 'pty_sessions') ORDER BY name"
      )
      .all() as Array<{ name: string }>

    expect(rows.map(row => row.name)).toEqual(["agents", "pty_sessions"])
  })

  it("starts a generic agent and persists lifecycle, PTY output, and group message events", async () => {
    const dir = tempDir("maw-start-agent-")
    const fakePty: PtyFactory = {
      spawn() {
        return {
          write() {},
          kill() {},
          onData(callback: (chunk: string) => void) {
            callback('raw boot\n<agent-message intent="status">Ready</agent-message>')
          },
          onExit() {}
        }
      }
    }
    const app = await buildApp({ dbPath: join(dir, "app.db"), logger: false, ptyFactory: fakePty })
    apps.push(app)

    const created = await app.inject({
      method: "POST",
      url: "/api/task-rooms",
      payload: {
        title: "Wire agent events",
        goal: "Persist session output in the room",
        templateId: "code-implementation",
        workspacePath: dir
      }
    })
    const room = created.json()

    const started = await app.inject({
      method: "POST",
      url: `/api/task-rooms/${room.id}/agents/start`,
      payload: {
        adapterId: "generic-pty",
        command: "fake-agent",
        args: ["--once"],
        cwd: dir,
        initialPrompt: "Report status."
      }
    })

    expect(started.statusCode).toBe(200)
    expect(started.json().status).toBe("started")
    expect(started.json().events.map((event: { type: string }) => event.type)).toEqual([
      "agent.started",
      "pty.output",
      "message.agent"
    ])

    const snapshot = await app.inject({ method: "GET", url: `/api/task-rooms/${room.id}` })
    expect(snapshot.statusCode).toBe(200)
    expect(snapshot.json().events.map((event: { type: string }) => event.type)).toEqual([
      "task.created",
      "agent.started",
      "pty.output",
      "message.agent"
    ])
    expect(snapshot.json().events.at(-1).payload).toMatchObject({
      intent: "status",
      content: "Ready",
      structured: true
    })
  })
})
