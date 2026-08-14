// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest"
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { TaskRoomView } from "../src/task-room/TaskRoomView"

const snapshot = {
  taskRoom: {
    id: "task_0000000001",
    title: "Design MVP",
    goal: "Build a local workbench",
    templateId: "architecture-design",
    status: "Discussing",
    workspacePath: "E:/muti-agent",
    createdAt: "2026-06-19T01:00:00.000Z",
    updatedAt: "2026-06-19T01:00:00.000Z"
  },
  events: [
    {
      id: "event_0000000001",
      taskRoomId: "task_0000000001",
      type: "agent.started" as const,
      actorType: "system" as const,
      actorId: "session-manager",
      timestamp: "2026-06-19T01:00:00.000Z",
      visibility: "public" as const,
      payload: { agentId: "agent_local", sessionId: "pty_0000000001" }
    },
    {
      id: "event_0000000002",
      taskRoomId: "task_0000000001",
      type: "pty.output" as const,
      actorType: "agent" as const,
      actorId: "agent_local",
      timestamp: "2026-06-19T01:00:01.000Z",
      visibility: "debug" as const,
      payload: { chunk: "raw boot" }
    },
    {
      id: "event_0000000003",
      taskRoomId: "task_0000000001",
      type: "message.agent" as const,
      actorType: "agent" as const,
      actorId: "agent_architect",
      timestamp: "2026-06-19T01:00:02.000Z",
      visibility: "public" as const,
      payload: { content: "Use event sourcing.", intent: "proposal" }
    },
    {
      id: "event_0000000004",
      taskRoomId: "task_0000000001",
      type: "artifact.created" as const,
      actorType: "system" as const,
      actorId: "artifact-service",
      timestamp: "2026-06-19T01:00:03.000Z",
      visibility: "public" as const,
      payload: {
        title: "Final MVP report",
        path: "E:/muti-agent/.multi-agent/tasks/task_0000000001/report.md"
      }
    },
    {
      id: "event_0000000005",
      taskRoomId: "task_0000000001",
      type: "worktree.diff_updated" as const,
      actorType: "system" as const,
      actorId: "worktree-manager",
      timestamp: "2026-06-19T01:00:04.000Z",
      visibility: "public" as const,
      payload: { filesChanged: 2, insertions: 3, deletions: 1 }
    }
  ]
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function json(data: unknown) {
  return new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json" } })
}

describe("TaskRoomView", () => {
  it("shows room title, roster, messages, decisions, approvals, artifacts, diffs, and session output", () => {
    vi.stubGlobal("fetch", vi.fn(async () => json([])))

    render(<TaskRoomView snapshot={snapshot} />)

    expect(screen.getByText("Design MVP")).toBeInTheDocument()
    expect(screen.getByText("Use event sourcing.")).toBeInTheDocument()
    expect(screen.getByText("Agents")).toBeInTheDocument()
    expect(screen.getByText("agent_local")).toBeInTheDocument()
    expect(screen.getByText("raw boot")).toBeInTheDocument()
    expect(screen.getAllByText("Final MVP report")).toHaveLength(2)
    expect(screen.getByText("E:/muti-agent/.multi-agent/tasks/task_0000000001/report.md")).toBeInTheDocument()
    expect(screen.getByText("2 files changed, 3 insertions, 1 deletion")).toBeInTheDocument()
    expect(screen.getByText("Decisions")).toBeInTheDocument()
    expect(screen.getByText("Approvals")).toBeInTheDocument()
    expect(screen.getByText("Artifacts")).toBeInTheDocument()
  })

  it("renders runtime controls and calls start, input, and stop session APIs", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? "GET"
      if (url === "/api/agents/adapters") {
        return json([
          {
            id: "generic-pty",
            displayName: "Generic PTY Agent",
            kind: "pty-cli",
            maturity: "mvp",
            availability: "configured",
            capabilities: { supportsInteractiveSession: true }
          },
          {
            id: "codex-cli",
            displayName: "Codex CLI",
            kind: "pty-cli",
            maturity: "mvp",
            availability: "installed",
            defaultCommand: { command: "C:\\Tools\\codex.exe", args: [] },
            capabilities: { supportsInteractiveSession: true }
          }
        ])
      }
      if (url === "/api/roles") {
        return json([{ id: "reviewer", name: "Reviewer", description: "Reviews plans" }])
      }
      if (url === "/api/task-rooms/task_0000000001/sessions" && method === "GET") return json([])
      if (url === "/api/task-rooms/task_0000000001/agents/start") {
        return json({
          status: "started",
          session: {
            id: "pty_2",
            taskRoomId: "task_0000000001",
            agentId: "agent_local",
            adapterId: "generic-pty",
            command: "fake-agent",
            args: [],
            cwd: "E:/muti-agent",
            status: "running",
            startedAt: "2026-06-20T00:00:00.000Z",
            updatedAt: "2026-06-20T00:00:00.000Z"
          },
          events: [{ type: "agent.started" }]
        })
      }
      if (url === "/api/task-rooms/task_0000000001/sessions/pty_2/input") {
        return json({ status: "sent", session: { id: "pty_2", status: "running" }, events: [{ type: "message.user" }] })
      }
      if (url === "/api/task-rooms/task_0000000001/sessions/pty_2/stop") {
        return json({
          status: "stopped",
          session: {
            id: "pty_2",
            taskRoomId: "task_0000000001",
            agentId: "agent_local",
            adapterId: "generic-pty",
            command: "fake-agent",
            args: [],
            cwd: "E:/muti-agent",
            status: "stopped",
            startedAt: "2026-06-20T00:00:00.000Z",
            updatedAt: "2026-06-20T00:00:03.000Z"
          },
          events: [{ type: "agent.stopped" }]
        })
      }
      return json([])
    })
    vi.stubGlobal("fetch", fetchMock)

    render(<TaskRoomView snapshot={snapshot} />)

    expect(await screen.findByText("Generic PTY Agent")).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText("Adapter"), { target: { value: "generic-pty" } })
    fireEvent.change(screen.getByLabelText("Role"), { target: { value: "reviewer" } })
    fireEvent.change(screen.getByLabelText("Command"), { target: { value: "fake-agent" } })
    fireEvent.click(screen.getByRole("button", { name: "Start" }))

    expect(await screen.findByText("running")).toBeInTheDocument()
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/task-rooms/task_0000000001/agents/start",
        expect.objectContaining({ method: "POST" })
      )
    })

    fireEvent.change(screen.getByLabelText("Follow-up input"), { target: { value: "Continue" } })
    fireEvent.click(screen.getByRole("button", { name: "Send" }))
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/task-rooms/task_0000000001/sessions/pty_2/input",
        expect.objectContaining({ method: "POST" })
      )
    })

    fireEvent.click(screen.getByRole("button", { name: "Stop" }))
    expect(await screen.findByText("stopped")).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/task-rooms/task_0000000001/sessions/pty_2/stop",
      expect.objectContaining({ method: "POST" })
    )
  })
})
