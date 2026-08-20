export type RiskLevel = "low" | "medium" | "high" | "deny"
export type ApprovalStatus = "pending" | "approved" | "rejected" | "modified"

export type ApprovalPromptDetect = {
  title: string
  riskLevel: RiskLevel
  approveInput: string
  rejectInput: string
}

export type Approval = {
  id: string
  taskRoomId: string
  requestEventId: string
  status: ApprovalStatus
  riskLevel: RiskLevel
  title: string
  requestedAction: Record<string, unknown>
  resolvedBy?: string
  resolvedAt?: string
}
