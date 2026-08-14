import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { openDatabase } from "../src/db/connection"
import { migrate } from "../src/db/migrations"
import { EventStore } from "../src/events/event-store"

const dirs: string[] = []
const dbs: Array<{ close(): void }> = []

function testDb() {
  const dir = mkdtempSync(join(tmpdir(), "maw-db-"))
  dirs.push(dir)
  const db = openDatabase(join(dir, "app.db"))
  dbs.push(db)
  migrate(db)
  return db
}

afterEach(() => {
  for (const db of dbs.splice(0)) db.close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("EventStore", () => {
  it("appends and reads events in append order for a task room", () => {
    const store = new EventStore(testDb())
    store.append({
      id: "event_b",
      taskRoomId: "task_0000000001",
      type: "message.user",
      actorType: "user",
      actorId: "user_local",
      timestamp: "2026-06-19T01:00:00.000Z",
      visibility: "public",
      payload: { content: "hello" }
    })
    store.append({
      id: "event_a",
      taskRoomId: "task_0000000001",
      type: "message.agent",
      actorType: "agent",
      actorId: "agent_claude",
      timestamp: "2026-06-19T01:00:00.000Z",
      visibility: "public",
      payload: { content: "hi" }
    })

    const events = store.listByTaskRoom("task_0000000001")
    expect(events.map(event => event.id)).toEqual(["event_b", "event_a"])
    expect(events[0].payload).toEqual({ content: "hello" })
  })
})