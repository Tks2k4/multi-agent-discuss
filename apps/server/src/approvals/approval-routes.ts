import type { Approval, ApprovalStatus } from "@maw/shared/approvals"
import type { BaseEvent } from "@maw/shared/events"
import { createId } from "@maw/shared/ids"
import type { FastifyInstance } from "fastify"
import type { SseBroker } from "../realtime/sse-broker.js"
import type { TaskRoomService } from "../task-rooms/task-room-service.js"
import type { ApprovalService } from "./approval-service.js"

type ResolveApprovalStatus = Exclude<ApprovalStatus, "pending">

export async function registerApprovalRoutes(
  app: FastifyInstance,
  approvals: ApprovalService,
  taskRooms: TaskRoomService,
  sse: SseBroker
): Promise<void> {
  app.post<{ Params: { id: string }; Body: { status: ResolveApprovalStatus } }>(
    "/api/approvals/:id/resolve",
    async (request, reply) => {
      if (!isResolveStatus(request.body.status)) return reply.code(400).send({ error: "Invalid approval status" })
      const result = resolveApproval(approvals, taskRooms, sse, request.params.id, request.body.status)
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
  return { approval, event }
}

function isResolveStatus(value: unknown): value is ResolveApprovalStatus {
  return value === "approved" || value === "rejected" || value === "modified"
}
