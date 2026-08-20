import type { Approval } from "../src/approvals"
import type { BaseEvent, EventType } from "../src/events"
import { projectTaskRoomState, type RuntimeSessionSummary } from "../src/room-state"
import type { TaskRoom } from "../src/task-room"
import { describe, expect, it } from "vitest"

const taskRoom: TaskRoom = {
  id: "task_1",
  title: "Realtime room",
  goal: "Project a live task room",
  templateId: "coding-task",
  status: "Discussing",
  workspacePath: "E:/muti-agent",
  createdAt: "2026-06-20T00:00:00.000Z",
  updatedAt: "2026-06-20T00:00:00.000Z"
}

function event(id: string, type: EventType, payload: Record<string, unknown>, visibility: BaseEvent["visibility"] = "public"): BaseEvent {
  return {
    id,
    taskRoomId: taskRoom.id,
    type,
    actorType: "system",
    actorId: "test",
    timestamp: `2026-06-20T00:00:0${id.at(-1)}.000Z`,
    visibility,
    payload
  }
}

describe("projectTaskRoomState", () => {
  it("projects public timeline, terminal chunks, runtime sessions, and pending decisions", () => {
    const session: RuntimeSessionSummary = {
      id: "pty_1",
      taskRoomId: taskRoom.id,
      agentId: "agent_codex",
      adapterId: "codex-cli",
      command: "codex",
      args: [],
      cwd: taskRoom.workspacePath,
      status: "running",
      startedAt: "2026-06-20T00:00:01.000Z",
      updatedAt: "2026-06-20T00:00:01.000Z"
    }

    const state = projectTaskRoomState({
      taskRoom,
      sessions: [session],
      approvals: [],
      events: [
        event("event_1", "message.agent", { content: "Ready" }),
        event("event_2", "pty.output", { chunk: "debug output", sessionId: "pty_1", agentId: "agent_codex" }, "debug"),
        event("event_3", "decision.requested", {
          title: "Pick merge strategy",
          reason: "Two agents proposed different diffs.",
          blocking: true,
          defaultOptionId: "manual",
          options: [
            { id: "manual", label: "Manual review" },
            { id: "auto", label: "Auto merge", description: "Let orchestrator choose." }
          ]
        })
      ]
    })

    expect(state.timelineEvents.map(item => item.type)).toEqual(["message.agent", "decision.requested"])
    expect(state.terminalChunks).toEqual([
      {
        eventId: "event_2",
        timestamp: "2026-06-20T00:00:02.000Z",
        agentId: "agent_codex",
        sessionId: "pty_1",
        chunk: "debug output"
      }
    ])
    expect(state.sessions).toEqual([session])
    expect(state.decisions).toEqual([
      {
        requestEventId: "event_3",
        taskRoomId: taskRoom.id,
        title: "Pick merge strategy",
        reason: "Two agents proposed different diffs.",
        blocking: true,
        status: "pending",
        defaultOptionId: "manual",
        options: [
          { id: "manual", label: "Manual review" },
          { id: "auto", label: "Auto merge", description: "Let orchestrator choose." }
        ]
      }
    ])
  })

  it("projects worktree summaries from worktree lifecycle events", () => {
    const state = projectTaskRoomState({
      taskRoom,
      sessions: [],
      approvals: [],
      events: [
        event("event_1", "worktree.created", { agentId: "agent_a", path: "/tmp/wt/a", baseRef: "HEAD" }),
        event("event_2", "worktree.diff_updated", {
          agentId: "agent_a",
          path: "/tmp/wt/a",
          diffStat: { filesChanged: 3, insertions: 10, deletions: 2 }
        }),
        event("event_3", "worktree.patch_created", { agentId: "agent_a", path: "/tmp/wt/a", patchPath: "/tmp/wt/a.patch" }),
        event("event_4", "worktree.merged", { agentId: "agent_a", path: "/tmp/wt/a" })
      ]
    })

    expect(state.worktrees).toEqual([
      {
        agentId: "agent_a",
        path: "/tmp/wt/a",
        createdAt: "2026-06-20T00:00:01.000Z",
        diffStat: { filesChanged: 3, insertions: 10, deletions: 2 },
        diffUpdatedAt: "2026-06-20T00:00:02.000Z",
        patchPath: "/tmp/wt/a.patch",
        merged: true
      }
    ])
  })

  it("marks decisions resolved and carries approvals, artifacts, and diff summaries", () => {
    const approval: Approval = {
      id: "approval_1",
      taskRoomId: taskRoom.id,
      requestEventId: "event_4",
      status: "pending",
      riskLevel: "high",
      title: "Run tests",
      requestedAction: { command: "npm test" }
    }

    const state = projectTaskRoomState({
      taskRoom,
      sessions: [],
      approvals: [approval],
      events: [
        event("event_1", "decision.requested", {
          title: "Choose reviewer",
          options: [{ id: "codex", label: "Codex" }]
        }),
        event("event_2", "decision.resolved", {
          requestEventId: "event_1",
          selectedOptionId: "codex",
          resolvedBy: "user_local"
        }),
        event("event_3", "artifact.created", { title: "Plan", path: "docs/plan.md" }),
        event("event_4", "worktree.diff_updated", {
          title: "Codex diff",
          diffStat: { filesChanged: 2, insertions: 12, deletions: 3 }
        })
      ]
    })

    expect(state.decisions).toEqual([
      {
        requestEventId: "event_1",
        resolvedEventId: "event_2",
        taskRoomId: taskRoom.id,
        title: "Choose reviewer",
        reason: "",
        blocking: false,
        status: "resolved",
        options: [{ id: "codex", label: "Codex" }],
        selectedOptionId: "codex",
        resolvedBy: "user_local",
        resolvedAt: "2026-06-20T00:00:02.000Z"
      }
    ])
    expect(state.approvals).toEqual([approval])
    expect(state.artifacts).toEqual([
      {
        eventId: "event_3",
        title: "Plan",
        path: "docs/plan.md",
        timestamp: "2026-06-20T00:00:03.000Z"
      }
    ])
    expect(state.diffSummaries).toEqual([
      {
        eventId: "event_4",
        title: "Codex diff",
        summary: "2 files changed, 12 insertions, 3 deletions",
        timestamp: "2026-06-20T00:00:04.000Z"
      }
    ])
  })
})
