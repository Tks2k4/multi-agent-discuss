// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { App } from "../src/app/App"

describe("create task flow", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("creates a task room through the API and opens the room", async () => {
    const createdRoom = {
      id: "task_0000000001",
      title: "Design MVP",
      goal: "Build a local workbench",
      templateId: "architecture-design",
      status: "Draft",
      workspacePath: "E:/muti-agent",
      createdAt: "2026-06-19T01:00:00.000Z",
      updatedAt: "2026-06-19T01:00:00.000Z"
    }
    const createdState = {
      taskRoom: createdRoom,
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
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? "GET"
      if (url === "/api/auth/status") {
        return { ok: true, json: async () => ({ authenticated: true }) }
      }
      if (url === "/api/task-rooms" && method === "GET") {
        return { ok: true, json: async () => [] }
      }
      if (url === "/api/task-rooms" && method === "POST") {
        return { ok: true, json: async () => createdRoom }
      }
      if (url === `/api/task-rooms/${createdRoom.id}/state`) {
        return { ok: true, json: async () => createdState }
      }
      return { ok: true, json: async () => [] }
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

    fireEvent.click(await screen.findByRole("button", { name: "New task" }))
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Design MVP" } })
    fireEvent.change(screen.getByLabelText("Goal"), { target: { value: "Build a local workbench" } })
    fireEvent.click(screen.getByRole("button", { name: "Create" }))

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/task-rooms",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({
            title: "Design MVP",
            goal: "Build a local workbench",
            templateId: "architecture-design",
            workspacePath: "E:/muti-agent"
          })
        })
      )
    })
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(`/api/task-rooms/${createdRoom.id}/state`)
    })
    expect(await screen.findByText("Design MVP")).toBeInTheDocument()
  })
})
