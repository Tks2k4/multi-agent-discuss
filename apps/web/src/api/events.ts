import type { BaseEvent } from "@maw/shared/events"

export function subscribeToTaskRoomEvents(taskRoomId: string, onEvent: (event: BaseEvent) => void): EventSource {
  const source = new EventSource(`/events/task-rooms/${taskRoomId}`)
  source.addEventListener("message", message => onEvent(JSON.parse(message.data) as BaseEvent))
  return source
}
