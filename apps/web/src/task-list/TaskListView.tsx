import type { TaskRoom } from "@maw/shared/task-room"

type TaskListViewProps = {
  rooms: TaskRoom[]
  onNewTask: () => void
  onOpenRoom: (taskRoomId: string) => void
}

export function TaskListView({ rooms, onNewTask, onOpenRoom }: TaskListViewProps) {
  return (
    <main className="page-shell">
      <header className="page-toolbar">
        <div>
          <p className="section-label">Multi-Agent Workbench</p>
          <h1>Tasks</h1>
        </div>
        <button className="primary-button" type="button" onClick={onNewTask}>
          New task
        </button>
      </header>
      <section className="task-list-panel" aria-label="Task rooms">
        {rooms.length === 0 ? (
          <div className="empty-state">
            <h2>No task rooms yet</h2>
            <p>Ready for a new room.</p>
          </div>
        ) : (
          <ul className="task-list">
            {rooms.map(room => (
              <li key={room.id}>
                <button
                  className="task-list-item"
                  type="button"
                  aria-label={`Open ${room.title}`}
                  onClick={() => onOpenRoom(room.id)}
                >
                  <div>
                    <strong>{room.title}</strong>
                    <span>{room.goal}</span>
                  </div>
                  <span className="status-chip">{room.status}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}
