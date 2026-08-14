import type { BaseEvent } from "@maw/shared/events"
import type { AppDatabase } from "../db/connection.js"

type EventRow = {
  id: string
  task_room_id: string
  type: BaseEvent["type"]
  actor_type: BaseEvent["actorType"]
  actor_id: string
  timestamp: string
  correlation_id: string | null
  causation_id: string | null
  visibility: BaseEvent["visibility"]
  payload_json: string
}

export class EventStore {
  constructor(private readonly db: AppDatabase) {}

  append(event: BaseEvent): void {
    this.db
      .prepare(
        `INSERT INTO events (
          id, task_room_id, type, actor_type, actor_id, timestamp,
          correlation_id, causation_id, visibility, payload_json
        ) VALUES (
          @id, @taskRoomId, @type, @actorType, @actorId, @timestamp,
          @correlationId, @causationId, @visibility, @payloadJson
        )`
      )
      .run({
        ...event,
        correlationId: event.correlationId ?? null,
        causationId: event.causationId ?? null,
        payloadJson: JSON.stringify(event.payload)
      })
  }

  listByTaskRoom(taskRoomId: string): BaseEvent[] {
    const rows = this.db
      .prepare("SELECT * FROM events WHERE task_room_id = ? ORDER BY sequence ASC")
      .all(taskRoomId) as EventRow[]
    return rows.map(rowToEvent)
  }
}

function rowToEvent(row: EventRow): BaseEvent {
  return {
    id: row.id,
    taskRoomId: row.task_room_id,
    type: row.type,
    actorType: row.actor_type,
    actorId: row.actor_id,
    timestamp: row.timestamp,
    correlationId: row.correlation_id ?? undefined,
    causationId: row.causation_id ?? undefined,
    visibility: row.visibility,
    payload: JSON.parse(row.payload_json) as Record<string, unknown>
  }
}
