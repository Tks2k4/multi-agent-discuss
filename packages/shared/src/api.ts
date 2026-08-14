import type { BaseEvent } from "./events.js"
import type { TaskRoomState } from "./room-state.js"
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

export type { TaskRoomState }
