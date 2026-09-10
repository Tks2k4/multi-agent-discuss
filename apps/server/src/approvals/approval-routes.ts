import type { Approval, ApprovalStatus } from "@maw/shared/approvals"
import type { BaseEvent } from "@maw/shared/events"
import { createId } from "@maw/shared/ids"
import type { FastifyInstance } from "fastify"
import type { SseBroker } from "../realtime/sse-broker.js"
import type { SessionManager } from "../sessions/session-manager.js"
import type { TaskRoomService } from "../task-rooms/task-room-service.js"
import type { WorktreeManager } from "../workspace/worktree-manager.js"
import type { ApprovalService } from "./approval-service.js"

type ResolveApprovalStatus = Exclude<ApprovalStatus, "pending">

export async function registerApprovalRoutes(
  app: FastifyInstance,
  approvals: ApprovalService,
  taskRooms: TaskRoomService,
  sse: SseBroker,
  worktrees: WorktreeManager,
  sessions: SessionManager
): Promise<void> {
  app.post<{ Params: { id: string }; Body: { status: ResolveApprovalStatus } }>(
    "/api/approvals/:id/resolve",
    async (request, reply) => {
      if (!isResolveStatus(request.body.status)) return reply.code(400).send({ error: "Invalid approval status" })
      const result = resolveApproval(approvals, taskRooms, sse, worktrees, sessions, request.params.id, request.body.status)
      if (!result) return reply.code(404).send({ error: "Approval not found" })
      return { ok: true }
    }
  )

  app.post<{
    Params: { id: string; approvalId: string }
    Body: { status: ResolveApprovalStatus }
  }>("/api/task-rooms/:id/approvals/:approvalId/resolve", async (request, reply) => {
    if (!isResolveStatus(request.body.status)) return reply.code(400).send({ error: "Invalid approval status" })
    const result = resolveApproval(
      approvals,
      taskRooms,
      sse,
      worktrees,
      sessions,
      request.params.approvalId,
      request.body.status,
      request.params.id
    )
    if (!result) return reply.code(404).send({ error: "Approval not found" })
    return result
  })
}

function resolveApproval(
  approvals: ApprovalService,
  taskRooms: TaskRoomService,
  sse: SseBroker,
  worktrees: WorktreeManager,
  sessions: SessionManager,
  approvalId: string,
  status: ResolveApprovalStatus,
  expectedTaskRoomId?: string
): { approval: Approval; event: BaseEvent } | undefined {
  const existing = approvals.get(approvalId)
  if (!existing || (expectedTaskRoomId && existing.taskRoomId !== expectedTaskRoomId)) return undefined
  const approval = approvals.resolve(approvalId, status, "user_local")
  if (!approval) return undefined

  const event: BaseEvent = {
    id: createId("event"),
    taskRoomId: approval.taskRoomId,
    type: "approval.resolved",
    actorType: "user",
    actorId: "user_local",
    timestamp: approval.resolvedAt ?? new Date().toISOString(),
    causationId: approval.requestEventId,
    visibility: "public",
    payload: {
      approvalId: approval.id,
      requestEventId: approval.requestEventId,
      status: approval.status,
      resolvedBy: approval.resolvedBy,
      title: approval.title
    }
  }
  taskRooms.appendEvent(event)
  sse.publish(event)

  if (approval.status === "approved" && approval.requestedAction.action === "worktree.merge") {
    const agentId = stringValue(approval.requestedAction, "agentId")
    const patchPath = stringValue(approval.requestedAction, "patchPath")
    const path = stringValue(approval.requestedAction, "path")
    if (agentId && patchPath && path) {
      try {
        worktrees.merge(path, patchPath)
        const mergedEvent: BaseEvent = {
          id: createId("event"),
          taskRoomId: approval.taskRoomId,
          type: "worktree.merged",
          actorType: "system",
          actorId: "worktree-manager",
          timestamp: new Date().toISOString(),
          causationId: approval.id,
          visibility: "public",
          payload: { agentId, path, patchPath }
        }
        taskRooms.appendEvent(mergedEvent)
        sse.publish(mergedEvent)
        try {
          worktrees.remove(path)
        } catch (cleanupError) {
          const cleanupEvent: BaseEvent = {
            id: createId("event"),
            taskRoomId: approval.taskRoomId,
            type: "error.raised",
            actorType: "system",
            actorId: "worktree-manager",
            timestamp: new Date().toISOString(),
            causationId: approval.id,
            visibility: "public",
            payload: {
              message: cleanupError instanceof Error ? cleanupError.message : String(cleanupError),
              action: "worktree.cleanup",
              agentId,
              path
            }
          }
          taskRooms.appendEvent(cleanupEvent)
          sse.publish(cleanupEvent)
        }
      } catch (error) {
        const errorEvent: BaseEvent = {
          id: createId("event"),
          taskRoomId: approval.taskRoomId,
          type: "error.raised",
          actorType: "system",
          actorId: "worktree-manager",
          timestamp: new Date().toISOString(),
          causationId: approval.id,
          visibility: "public",
          payload: {
            message: error instanceof Error ? error.message : String(error),
            action: "worktree.merge",
            agentId,
            path
          }
        }
        taskRooms.appendEvent(errorEvent)
        sse.publish(errorEvent)
      }
    }
  }

  if (approval.status !== "pending" && approval.requestedAction.action === "cli.approval") {
    const sessionId = stringValue(approval.requestedAction, "sessionId")
    if (sessionId) {
      sessions.sendApprovalDecision(sessionId, approval.id, approval.status === "approved" ? "approve" : "reject")
    }
  }

  return { approval, event }
}

function stringValue(payload: Record<string, unknown>, key: string): string | undefined {
  const value = payload[key]
  return typeof value === "string" && value.length > 0 ? value : undefined
}

function isResolveStatus(value: unknown): value is ResolveApprovalStatus {
  return value === "approved" || value === "rejected" || value === "modified"
}
