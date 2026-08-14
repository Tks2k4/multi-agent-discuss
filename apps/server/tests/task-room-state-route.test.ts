import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { buildApp } from "../src/app"
import type { PtyFactory } from "../src/sessions/pty-process"

const dirs: string[] = []
const apps: Array<{ close(): Promise<void> }> = []

function tempDir(prefix: string) {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  dirs.push(dir)
  return dir
}

afterEach(async () => {
  for (const app of apps.splice(0)) await app.close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("task room state route", () => {
  it("returns a live room projection with timeline, terminal chunks, sessions, and empty collections", async () => {
    const dir = tempDir("maw-room-state-")
    const fakePty: PtyFactory = {
      spawn() {
        return {
          write() {},
          kill() {},
          onData(callback: (chunk: string) => void) {
            callback("boot log")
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
        title: "Open live room",
        goal: "Return room projections",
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
        agentId: "agent_runtime",
        command: "fake-agent",
        cwd: dir,
        initialPrompt: "Start"
      }
    })
    const sessionId = started.json().session.id

    const stopped = await app.inject({
      method: "POST",
      url: `/api/task-rooms/${room.id}/sessions/${sessionId}/stop`
    })
    expect(stopped.statusCode).toBe(200)

    const state = await app.inject({ method: "GET", url: `/api/task-rooms/${room.id}/state` })

    expect(state.statusCode).toBe(200)
    const body = state.json()
    expect(body.taskRoom.id).toBe(room.id)
    expect(body.events.map((event: { type: string }) => event.type)).toEqual([
      "task.created",
      "agent.started",
      "pty.output",
      "agent.stopped"
    ])
    expect(body.timelineEvents.map((event: { type: string }) => event.type)).toEqual([])
    expect(body.terminalChunks).toEqual([
      expect.objectContaining({ agentId: "agent_runtime", sessionId, chunk: "boot log" })
    ])
    expect(body.sessions).toEqual([
      expect.objectContaining({ id: sessionId, agentId: "agent_runtime", status: "stopped" })
    ])
    expect(body.decisions).toEqual([])
    expect(body.approvals).toEqual([])
    expect(body.artifacts).toEqual([])
    expect(body.diffSummaries).toEqual([])
  })

  it("returns 404 for an unknown room state", async () => {
    const dir = tempDir("maw-room-state-missing-")
    const app = await buildApp({ dbPath: join(dir, "app.db"), logger: false })
    apps.push(app)

    const state = await app.inject({ method: "GET", url: "/api/task-rooms/task_missing/state" })

    expect(state.statusCode).toBe(404)
  })
})
