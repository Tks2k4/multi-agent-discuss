import type { TaskRoomState } from "@maw/shared/api"
import type { Approval, ApprovalStatus, RiskLevel } from "@maw/shared/approvals"
import type { BaseEvent } from "@maw/shared/events"
import { projectTaskRoomState } from "@maw/shared/room-state"

export function mergeTaskRoomEvent(state: TaskRoomState, event: BaseEvent): TaskRoomState {
  if (event.taskRoomId !== state.taskRoom.id || state.events.some(current => current.id === event.id)) return state

  const approvals = mergeApprovals(state.approvals, event)

  return projectTaskRoomState({
    taskRoom: state.taskRoom,
    events: [...state.events, event],
    sessions: state.sessions,
    approvals
  })
}

function mergeApprovals(approvals: Approval[], event: BaseEvent): Approval[] {
  if (event.type === "approval.requested") {
    const approvalId = stringValue(event.payload, "approvalId")
    if (!approvalId || approvals.some(approval => approval.id === approvalId)) return approvals
    return [
      ...approvals,
      {
        id: approvalId,
        taskRoomId: event.taskRoomId,
        requestEventId: event.id,
        status: "pending",
        riskLevel: riskValue(event.payload) ?? "high",
        title: stringValue(event.payload, "title") ?? "Approval required",
        requestedAction: recordValue(event.payload, "requestedAction") ?? {}
      }
    ]
  }

  if (event.type === "approval.resolved") {
    const approvalId = stringValue(event.payload, "approvalId")
    if (!approvalId) return approvals
    return approvals.map(approval => {
      if (approval.id !== approvalId) return approval
      return {
        ...approval,
        status: statusValue(event.payload) ?? approval.status,
        resolvedBy: stringValue(event.payload, "resolvedBy"),
        resolvedAt: stringValue(event.payload, "resolvedAt") ?? new Date().toISOString()
      }
    })
  }

  return approvals
}

function stringValue(payload: Record<string, unknown>, key: string): string | undefined {
  const value = payload[key]
  return typeof value === "string" && value.length > 0 ? value : undefined
}

function riskValue(payload: Record<string, unknown>): RiskLevel | undefined {
  const value = payload["riskLevel"]
  return value === "low" || value === "medium" || value === "high" || value === "deny" ? value : undefined
}

function statusValue(payload: Record<string, unknown>): ApprovalStatus | undefined {
  const value = payload["status"]
  return value === "pending" || value === "approved" || value === "rejected" || value === "modified"
    ? value
    : undefined
}

function recordValue(payload: Record<string, unknown>, key: string): Record<string, unknown> | undefined {
  const value = payload[key]
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined
}
