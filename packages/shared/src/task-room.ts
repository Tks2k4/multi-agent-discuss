export type TaskRoomStatus =
  | "Draft"
  | "Starting"
  | "Discussing"
  | "WaitingForUserDecision"
  | "Executing"
  | "Reviewing"
  | "Completed"
  | "Failed"
  | "Cancelled"

export type TaskRoom = {
  id: string
  title: string
  goal: string
  templateId: string
  status: TaskRoomStatus
  workspacePath: string
  createdAt: string
  updatedAt: string
}
