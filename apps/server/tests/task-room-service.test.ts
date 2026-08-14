import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { openDatabase } from "../src/db/connection"
import { migrate } from "../src/db/migrations"
import { EventStore } from "../src/events/event-store"
import { TaskRoomService } from "../src/task-rooms/task-room-service"

const dirs: string[] = []
const dbs: Array<{ close(): void }> = []

function service() {
  const dir = mkdtempSync(join(tmpdir(), "maw-task-"))
  dirs.push(dir)
  const db = openDatabase(join(dir, "app.db"))
  dbs.push(db)
  migrate(db)
  return new TaskRoomService(db, new EventStore(db))
}

afterEach(() => {
  for (const db of dbs.splice(0)) db.close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("TaskRoomService", () => {
  it("creates a draft task room and appends task.created", () => {
    const taskRooms = service()
    const room = taskRooms.create({
      title: "Design MVP",
      goal: "Create an implementation path",
      templateId: "architecture-design",
      workspacePath: "E:/muti-agent"
    })

    const snapshot = taskRooms.snapshot(room.id)
    expect(room.status).toBe("Draft")
    expect(taskRooms.list()).toEqual([room])
    expect(snapshot.taskRoom).toEqual(room)
    expect(snapshot.events[0]).toMatchObject({
      taskRoomId: room.id,
      type: "task.created",
      actorType: "user",
      actorId: "user_local",
      visibility: "public"
    })
    expect(snapshot.events[0].payload).toEqual({
      title: "Design MVP",
      goal: "Create an implementation path",
      templateId: "architecture-design"
    })
  })
})
