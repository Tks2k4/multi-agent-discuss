import type { TaskRoomState } from "@maw/shared/api"
import type { BaseEvent } from "@maw/shared/events"
import { projectTaskRoomState } from "@maw/shared/room-state"

export function mergeTaskRoomEvent(state: TaskRoomState, event: BaseEvent): TaskRoomState {
  if (event.taskRoomId !== state.taskRoom.id || state.events.some(current => current.id === event.id)) return state

  return projectTaskRoomState({
    taskRoom: state.taskRoom,
    events: [...state.events, event],
    sessions: state.sessions,
    approvals: state.approvals
  })
}
