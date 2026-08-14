import { describe, expect, it } from "vitest"
import { GenericPtyAdapter } from "../src/sessions/adapters/generic-pty-adapter"
import type { PtyFactory } from "../src/sessions/pty-process"
import { SessionManager } from "../src/sessions/session-manager"

function createFakePty() {
  const writes: string[] = []
  const spawns: Array<{ command: string; args: string[]; cwd: string }> = []
  const dataCallbacks: Array<(chunk: string) => void> = []
  const exitCallbacks: Array<(exit: { exitCode: number; signal?: number }) => void> = []
  let killCount = 0

  const factory: PtyFactory = {
    spawn(command, args, options) {
      spawns.push({ command, args, cwd: options.cwd })
      return {
        write(input: string) {
          writes.push(input)
        },
        kill() {
          killCount += 1
        },
        onData(callback: (chunk: string) => void) {
          dataCallbacks.push(callback)
        },
        onExit(callback: (exit: { exitCode: number; signal?: number }) => void) {
          exitCallbacks.push(callback)
        }
      }
    }
  }

  return {
    factory,
    writes,
    spawns,
    get killCount() {
      return killCount
    },
    emitData(chunk: string) {
      for (const callback of dataCallbacks) callback(chunk)
    },
    emitExit(exit: { exitCode: number; signal?: number }) {
      for (const callback of exitCallbacks) callback(exit)
    }
  }
}

function startInput(overrides: Partial<Parameters<SessionManager["start"]>[0]> = {}) {
  return {
    taskRoomId: "task_0000000001",
    agentId: "agent_0000000001",
    adapter: new GenericPtyAdapter(),
    command: "fake-agent",
    args: ["--interactive"],
    cwd: "E:\\workspace",
    initialPrompt: "You are the Reviewer.",
    ...overrides
  }
}

function sessionIdFrom(events: Awaited<ReturnType<SessionManager["start"]>>) {
  return String(events.find(event => event.type === "agent.started")?.payload.sessionId)
}

describe("SessionManager", () => {
  it("starts a session, exposes status snapshots, and converts PTY output into events", async () => {
    const fakePty = createFakePty()
    const manager = new SessionManager(fakePty.factory)

    const events = await manager.start(startInput())
    const sessionId = sessionIdFrom(events)
    fakePty.emitData('raw boot\n<agent-message intent="status">Ready</agent-message>')

    expect(fakePty.spawns[0]).toEqual({ command: "fake-agent", args: ["--interactive"], cwd: "E:\\workspace" })
    expect(fakePty.writes[0]).toContain("You are the Reviewer.")
    expect(manager.status(sessionId)).toMatchObject({
      id: sessionId,
      taskRoomId: "task_0000000001",
      agentId: "agent_0000000001",
      adapterId: "generic-pty",
      command: "fake-agent",
      args: ["--interactive"],
      cwd: "E:\\workspace",
      status: "running"
    })
    expect(manager.list("task_0000000001")).toHaveLength(1)
    expect(manager.list("other_room")).toEqual([])
    expect(events.map(event => event.type)).toContain("agent.started")
    expect(events.map(event => event.type)).toContain("pty.output")
    expect(events.map(event => event.type)).toContain("message.agent")
    expect(events.find(event => event.type === "message.agent")?.payload).toMatchObject({
      intent: "status",
      content: "Ready",
      structured: true
    })
  })

  it("sends follow-up input through the adapter and records a user message event", async () => {
    const fakePty = createFakePty()
    const manager = new SessionManager(fakePty.factory)
    const sessionId = sessionIdFrom(await manager.start(startInput()))

    const events = manager.sendInput(sessionId, { content: "Continue", actorId: "user_1" })

    expect(fakePty.writes.at(-1)).toBe("Continue\r")
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({
      taskRoomId: "task_0000000001",
      type: "message.user",
      actorType: "user",
      actorId: "user_1",
      visibility: "public",
      payload: {
        agentId: "agent_0000000001",
        sessionId,
        content: "Continue"
      }
    })
  })

  it("stops a running PTY session and records an agent stopped event", async () => {
    const fakePty = createFakePty()
    const manager = new SessionManager(fakePty.factory)
    const sessionId = sessionIdFrom(await manager.start(startInput()))

    const events = manager.stop(sessionId)

    expect(fakePty.killCount).toBe(1)
    expect(events).toHaveLength(1)
    expect(events[0]).toMatchObject({
      type: "agent.stopped",
      actorType: "system",
      payload: { agentId: "agent_0000000001", sessionId, reason: "requested" }
    })
    expect(manager.status(sessionId)).toMatchObject({ status: "stopped" })
  })

  it("marks a session stopped when the PTY exits and publishes the lifecycle event", async () => {
    const fakePty = createFakePty()
    const observed: string[] = []
    const manager = new SessionManager(fakePty.factory)
    const sessionId = sessionIdFrom(
      await manager.start(
        startInput({
          onEvent: event => observed.push(event.type)
        })
      )
    )

    fakePty.emitExit({ exitCode: 7 })

    expect(observed).toContain("agent.started")
    expect(observed).toContain("agent.stopped")
    expect(manager.status(sessionId)).toMatchObject({
      status: "stopped",
      exitCode: 7
    })
  })
})