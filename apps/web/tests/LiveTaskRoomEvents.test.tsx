// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"
import type { TaskRoomState } from "@maw/shared/api"
import type { BaseEvent } from "@maw/shared/events"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { App } from "../src/app/App"

const room = {
  id: "task_live",
  title: "Live task room",
  goal: "Stream room events",
  templateId: "research-synthesis",
  status: "Discussing" as const,
  workspacePath: "E:/muti-agent",
  createdAt: "2026-06-21T00:00:00.000Z",
  updatedAt: "2026-06-21T00:00:00.000Z"
}

const initialState: TaskRoomState = {
  taskRoom: room,
  events: [],
  timelineEvents: [],
  sessions: [],
  decisions: [],
  approvals: [],
  artifacts: [],
  terminalChunks: [],
  diffSummaries: [],
  worktrees: []
}

class FakeEventSource {
  static instances: FakeEventSource[] = []
  readonly close = vi.fn()
  private readonly messageListeners: Array<(message: { data: string }) => void> = []

  constructor(readonly url: string) {
    FakeEventSource.instances.push(this)
  }

  addEventListener(type: string, listener: (message: { data: string }) => void) {
    if (type === "message") this.messageListeners.push(listener)
  }

  emit(event: BaseEvent) {
    for (const listener of this.messageListeners) listener({ data: JSON.stringify(event) })
  }
}

afterEach(() => {
  cleanup()
  FakeEventSource.instances = []
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function json(data: unknown) {
  return new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json" } })
}

function event(id: string, type: BaseEvent["type"], payload: Record<string, unknown>): BaseEvent {
  return {
    id,
    taskRoomId: room.id,
    type,
    actorType: type === "message.agent" || type === "pty.output" ? "agent" : "system",
    actorId: "agent_live",
    timestamp: "2026-06-21T00:00:01.000Z",
    visibility: type === "pty.output" ? "debug" : "public",
    payload
  }
}

function stubApi() {
  vi.stubGlobal("EventSource", FakeEventSource)
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url === "/api/auth/status") return json({ authenticated: true })
      if (url === "/api/task-rooms") return json([room])
      if (url === `/api/task-rooms/${room.id}/state`) return json(initialState)
      return json([])
    })
  )
}

describe("live task room events", () => {
  it("merges message and terminal events immediately without rendering duplicates", async () => {
    stubApi()
    render(<App />)
    fireEvent.click(await screen.findByRole("button", { name: /Live task room/ }))

    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1))
    const source = FakeEventSource.instances[0]!
    expect(source.url).toBe(`/events/task-rooms/${room.id}`)

    const message = event("event_message", "message.agent", { content: "Live proposal" })
    source.emit(message)
    source.emit(message)
    expect(await screen.findAllByText("Live proposal")).toHaveLength(1)

    source.emit(event("event_output", "pty.output", { chunk: "live terminal output" }))
    expect(await screen.findByText("live terminal output")).toBeInTheDocument()
  })

  it("closes the EventSource when the room is unmounted", async () => {
    stubApi()
    const view = render(<App />)
    fireEvent.click(await screen.findByRole("button", { name: /Live task room/ }))

    await waitFor(() => expect(FakeEventSource.instances).toHaveLength(1))
    const source = FakeEventSource.instances[0]!
    view.unmount()

    expect(source.close).toHaveBeenCalledOnce()
  })
})
