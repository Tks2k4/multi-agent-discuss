import type { BaseEvent } from "./events.js"
import type { DiffStat, TaskRoomState, WorktreeSummary } from "./room-state.js"
import type { TaskRoom } from "./task-room.js"

export type CreateTaskRoomRequest = {
  title: string
  goal: string
  templateId: string
  workspacePath: string
}

export type TaskRoomSnapshot = {
  taskRoom: TaskRoom
  events: BaseEvent[]
}

export type CreateWorktreeRequest = {
  agentId: string
  baseRef?: string
}

export type WorktreeDiffResponse = {
  agentId: string
  path: string
  diffStat: DiffStat
  patchPath?: string
}

export type WorktreeListResponse = WorktreeSummary[]

export type { TaskRoomState }
