import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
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

function writeRole(root: string) {
  const roleDir = join(root, ".multi-agent", "roles")
  mkdirSync(roleDir, { recursive: true })
  writeFileSync(
    join(roleDir, "reviewer.yaml"),
    [
      "id: reviewer",
      "name: Reviewer",
      "description: Reviews plans critically.",
      "system_prompt: Challenge weak assumptions.",
      ""
    ].join("\n")
  )
}

function createFakePty() {
  const writes: string[] = []
  let killCount = 0
  const factory: PtyFactory = {
    spawn() {
      return {
        write(input: string) {
          writes.push(input)
        },
        kill() {
          killCount += 1
        },
        onData() {},
        onExit() {}
      }
    }
  }

  return {
    factory,
    writes,
    get killCount() {
      return killCount
    }
  }
}

afterEach(async () => {
  for (const app of apps.splice(0)) await app.close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("task room session routes", () => {
  it("starts, lists, sends input to, and stops a room session", async () => {
    const dir = tempDir("maw-session-routes-")
    writeRole(dir)
    const fakePty = createFakePty()
    const app = await buildApp({
      dbPath: join(dir, "app.db"),
      logger: false,
      workspaceRoot: dir,
      ptyFactory: fakePty.factory
    })
    apps.push(app)

    const created = await app.inject({
      method: "POST",
      url: "/api/task-rooms",
      payload: {
        title: "Run agents",
        goal: "Discuss the runtime API",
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
        roleId: "reviewer",
        agentId: "agent_reviewer",
        command: "fake-agent",
        cwd: dir
      }
    })

    expect(started.statusCode).toBe(200)
    const startBody = started.json()
    const sessionId = startBody.events.find((event: { type: string }) => event.type === "agent.started").payload
      .sessionId
    expect(fakePty.writes[0]).toContain("Challenge weak assumptions.")
    expect(fakePty.writes[0]).toContain("Task goal: Discuss the runtime API")
    expect(startBody.session).toMatchObject({
      id: sessionId,
      taskRoomId: room.id,
      agentId: "agent_reviewer",
      status: "running"
    })

    const listed = await app.inject({ method: "GET", url: `/api/task-rooms/${room.id}/sessions` })
    expect(listed.statusCode).toBe(200)
    expect(listed.json()).toEqual([expect.objectContaining({ id: sessionId, status: "running" })])

    const status = await app.inject({ method: "GET", url: `/api/task-rooms/${room.id}/sessions/${sessionId}` })
    expect(status.statusCode).toBe(200)
    expect(status.json()).toMatchObject({ id: sessionId, command: "fake-agent" })

    const input = await app.inject({
      method: "POST",
      url: `/api/task-rooms/${room.id}/sessions/${sessionId}/input`,
      payload: { content: "Continue", actorId: "user_1" }
    })
    expect(input.statusCode).toBe(200)
    expect(fakePty.writes.at(-1)).toBe("Continue\r")
    expect(input.json().events.map((event: { type: string }) => event.type)).toEqual(["message.user"])

    const stopped = await app.inject({
      method: "POST",
      url: `/api/task-rooms/${room.id}/sessions/${sessionId}/stop`
    })
    expect(stopped.statusCode).toBe(200)
    expect(fakePty.killCount).toBe(1)
    expect(stopped.json().events.map((event: { type: string }) => event.type)).toEqual(["agent.stopped"])
    expect(stopped.json().session).toMatchObject({ id: sessionId, status: "stopped" })

    const snapshot = await app.inject({ method: "GET", url: `/api/task-rooms/${room.id}` })
    expect(snapshot.json().events.map((event: { type: string }) => event.type)).toEqual([
      "task.created",
      "agent.started",
      "message.user",
      "agent.stopped"
    ])
  })
})
