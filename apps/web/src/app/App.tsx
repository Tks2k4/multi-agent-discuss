import type { TaskRoomState } from "@maw/shared/api"
import type { TaskRoom } from "@maw/shared/task-room"
import { useEffect, useState } from "react"
import { createTaskRoom, getTaskRoomState, listTaskRooms, TOKEN_STORAGE_KEY } from "../api/client.js"
import { subscribeToTaskRoomEvents } from "../api/events.js"
import { TokenGate } from "../auth/TokenGate.js"
import { CreateTaskView, type CreateTaskInput } from "../create-task/CreateTaskView.js"
import { TaskListView } from "../task-list/TaskListView.js"
import { mergeTaskRoomEvent } from "../task-room/live-state.js"
import { TaskRoomView } from "../task-room/TaskRoomView.js"
import { routes, type AppView } from "./routes.js"

type AuthState = "checking" | "authed" | "denied"

export function App() {
  const [auth, setAuth] = useState<AuthState>("checking")
  const [view, setView] = useState<AppView>(routes.list)
  const [rooms, setRooms] = useState<TaskRoom[]>([])
  const [roomState, setRoomState] = useState<TaskRoomState | null>(null)

  useEffect(() => {
    let mounted = true
    ;(async () => {
      const params = new URLSearchParams(window.location.search)
      const urlToken = params.get("token")
      if (urlToken) {
        sessionStorage.setItem(TOKEN_STORAGE_KEY, urlToken)
        try {
          await fetch(`/api/auth/token-login?token=${encodeURIComponent(urlToken)}`)
        } catch {
          // Token login is best-effort; the status check below decides.
        }
        window.history.replaceState({}, "", window.location.pathname)
      }
      try {
        const res = await fetch("/api/auth/status")
        const body = (await res.json()) as { authenticated: boolean }
        if (mounted) setAuth(body.authenticated ? "authed" : "denied")
      } catch {
        if (mounted) setAuth("denied")
      }
    })()
    return () => {
      mounted = false
    }
  }, [])

  useEffect(() => {
    if (auth !== "authed") return
    listTaskRooms().then(setRooms).catch(() => setRooms([]))
  }, [auth])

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
    listTaskRooms().then(setRooms).catch(() => setRooms([]))
  }

  if (auth === "checking") {
    return (
      <main className="app-loading">
        <p>Loading…</p>
      </main>
    )
  }

  if (auth === "denied") {
    return <TokenGate onAuthed={() => setAuth("authed")} />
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
