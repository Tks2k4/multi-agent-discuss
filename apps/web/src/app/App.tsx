import type { TaskRoomState } from "@maw/shared/api"
import type { TaskRoom } from "@maw/shared/task-room"
import { useEffect, useState } from "react"
import { createTaskRoom, getTaskRoomState, listTaskRooms } from "../api/client.js"
import { subscribeToTaskRoomEvents } from "../api/events.js"
import { CreateTaskView, type CreateTaskInput } from "../create-task/CreateTaskView.js"
import { TaskListView } from "../task-list/TaskListView.js"
import { mergeTaskRoomEvent } from "../task-room/live-state.js"
import { TaskRoomView } from "../task-room/TaskRoomView.js"
import { routes, type AppView } from "./routes.js"

export function App() {
  const [view, setView] = useState<AppView>(routes.list)
  const [rooms, setRooms] = useState<TaskRoom[]>([])
  const [roomState, setRoomState] = useState<TaskRoomState | null>(null)

  useEffect(() => {
    listTaskRooms().then(setRooms).catch(() => setRooms([]))
  }, [])

  const activeTaskRoomId = view === routes.room ? roomState?.taskRoom.id : undefined

  useEffect(() => {
    if (!activeTaskRoomId) return
    const source = subscribeToTaskRoomEvents(activeTaskRoomId, event => {
      setRoomState(current => {
        if (!current || current.taskRoom.id !== activeTaskRoomId) return current
        return mergeTaskRoomEvent(current, event)
      })
    })
    return () => source.close()
  }, [activeTaskRoomId])

  async function openRoom(taskRoomId: string) {
    const state = await getTaskRoomState(taskRoomId)
    setRoomState(state)
    setView(routes.room)
  }

  if (view === routes.create) {
    return (
      <CreateTaskView
        onCreate={async (input: CreateTaskInput) => {
          const room = await createTaskRoom(input)
          await openRoom(room.id)
        }}
      />
    )
  }

  if (view === routes.room && roomState) return <TaskRoomView snapshot={roomState} />

  return (
    <TaskListView
      rooms={rooms}
      onNewTask={() => setView(routes.create)}
      onOpenRoom={taskRoomId => void openRoom(taskRoomId)}
    />
  )
}
