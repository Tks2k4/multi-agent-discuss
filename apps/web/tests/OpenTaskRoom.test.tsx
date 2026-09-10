// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"
import type { TaskRoomState } from "@maw/shared/api"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { App } from "../src/app/App"

const room = {
  id: "task_existing",
  title: "Existing research room",
  goal: "Resume the saved discussion",
  templateId: "research-synthesis",
  status: "Discussing" as const,
  workspacePath: "E:/muti-agent",
  createdAt: "2026-06-21T00:00:00.000Z",
  updatedAt: "2026-06-21T00:01:00.000Z"
}

const message = {
  id: "event_saved_message",
  taskRoomId: room.id,
  type: "message.agent" as const,
  actorType: "agent" as const,
  actorId: "agent_researcher",
  timestamp: "2026-06-21T00:01:00.000Z",
  visibility: "public" as const,
  payload: { content: "Persisted findings are ready.", intent: "result" }
}

const roomState: TaskRoomState = {
  taskRoom: room,
  events: [message],
  timelineEvents: [message],
  sessions: [],
  decisions: [],
  approvals: [],
  artifacts: [],
  terminalChunks: [],
  diffSummaries: [],
  worktrees: []
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function json(data: unknown) {
  return new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json" } })
}

describe("open task room flow", () => {
  it("opens an existing task room from the list and loads its projected state", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url === "/api/auth/status") return json({ authenticated: true })
      if (url === "/api/task-rooms") return json([room])
      if (url === `/api/task-rooms/${room.id}/state`) return json(roomState)
      return json([])
    })
    vi.stubGlobal("fetch", fetchMock)
    vi.stubGlobal(
      "EventSource",
      class {
        addEventListener() {}
        close() {}
      }
    )

    render(<App />)

    fireEvent.click(await screen.findByRole("button", { name: /Existing research room/ }))

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(`/api/task-rooms/${room.id}/state`)
    })
    expect(await screen.findByText("Persisted findings are ready.")).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: room.title, level: 1 })).toBeInTheDocument()
  })
})
