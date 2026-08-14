import type { Approval, ApprovalStatus, RiskLevel } from "@maw/shared/approvals"
import { createId } from "@maw/shared/ids"
import type { AppDatabase } from "../db/connection.js"

type ApprovalRow = {
  id: string
  task_room_id: string
  request_event_id: string
  status: ApprovalStatus
  risk_level: RiskLevel
  title: string
  requested_action_json: string
  resolved_by: string | null
  resolved_at: string | null
}

export class ApprovalService {
  constructor(private readonly db: AppDatabase) {}

  request(input: {
    taskRoomId: string
    requestEventId: string
    riskLevel: RiskLevel
    title: string
    requestedAction: Record<string, unknown>
  }): Approval {
    const approval: Approval = {
      id: createId("approval"),
      taskRoomId: input.taskRoomId,
      requestEventId: input.requestEventId,
      status: "pending",
      riskLevel: input.riskLevel,
      title: input.title,
      requestedAction: input.requestedAction
    }

    this.db
      .prepare(
        `INSERT INTO approvals (
          id, task_room_id, request_event_id, status, risk_level, title, requested_action_json
        ) VALUES (
          @id, @taskRoomId, @requestEventId, @status, @riskLevel, @title, @requestedActionJson
        )`
      )
      .run({ ...approval, requestedActionJson: JSON.stringify(approval.requestedAction) })

    return approval
  }

  resolve(id: string, status: Exclude<ApprovalStatus, "pending">, resolvedBy: string): Approval | undefined {
    this.db
      .prepare("UPDATE approvals SET status = ?, resolved_by = ?, resolved_at = ? WHERE id = ?")
      .run(status, resolvedBy, new Date().toISOString(), id)
    return this.get(id)
  }

  get(id: string): Approval | undefined {
    const row = this.db.prepare("SELECT * FROM approvals WHERE id = ?").get(id) as ApprovalRow | undefined
    return row ? rowToApproval(row) : undefined
  }

  listByTaskRoom(taskRoomId: string): Approval[] {
    const rows = this.db
      .prepare("SELECT * FROM approvals WHERE task_room_id = ? ORDER BY id ASC")
      .all(taskRoomId) as ApprovalRow[]
    return rows.map(rowToApproval)
  }
}

function rowToApproval(row: ApprovalRow): Approval {
  return {
    id: row.id,
    taskRoomId: row.task_room_id,
    requestEventId: row.request_event_id,
    status: row.status,
    riskLevel: row.risk_level,
    title: row.title,
    requestedAction: JSON.parse(row.requested_action_json) as Record<string, unknown>,
    resolvedBy: row.resolved_by ?? undefined,
    resolvedAt: row.resolved_at ?? undefined
  }
}
