import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { buildApp } from "../src/app"
import type { PtyFactory, PtyProcess } from "../src/sessions/pty-process"

const dirs: string[] = []
const apps: Array<{ close(): Promise<void> }> = []

function createFakePty() {
  const writes: string[] = []
  let dataCallback: ((chunk: string) => void) | undefined
  const factory: PtyFactory = {
    spawn(): PtyProcess {
      return {
        write(input: string) {
          writes.push(input)
        },
        kill() {},
        onData(callback: (chunk: string) => void) {
          dataCallback = callback
        },
        onExit() {}
      }
    }
  }

  return {
    factory,
    writes,
    emit(chunk: string) {
      dataCallback?.(chunk)
    }
  }
}

afterEach(async () => {
  for (const app of apps.splice(0)) await app.close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("approval interception routes", () => {
  it("creates an approval for a detected CLI prompt and writes the decision back to the PTY", async () => {
    const dir = mkdtempSync(join(tmpdir(), "maw-approval-interception-"))
    dirs.push(dir)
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
        title: "Approval interception",
        goal: "Intercept a CLI approval prompt",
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
        agentId: "agent_cli",
        command: "fake-agent",
        cwd: dir
      }
    })
    expect(started.statusCode).toBe(200)
    const sessionId = started.json().events.find((event: { type: string }) => event.type === "agent.started").payload
      .sessionId as string

    fakePty.emit("Do you want to run this command? [y/N]")

    const state = await app.inject({ method: "GET", url: `/api/task-rooms/${room.id}/state` })
    const pendingApprovals = state.json().approvals.filter((approval: { status: string }) => approval.status === "pending")
    expect(pendingApprovals).toHaveLength(1)
    const approvalId = pendingApprovals[0]?.id as string

    const resolved = await app.inject({
      method: "POST",
      url: `/api/task-rooms/${room.id}/approvals/${approvalId}/resolve`,
      payload: { status: "approved" }
    })
    expect(resolved.statusCode).toBe(200)

    expect(fakePty.writes.at(-1)).toBe("y\r")

    const afterState = await app.inject({ method: "GET", url: `/api/task-rooms/${room.id}/state` })
    expect(afterState.json().approvals.find((approval: { id: string }) => approval.id === approvalId)).toMatchObject({
      status: "approved"
    })
  })
})
