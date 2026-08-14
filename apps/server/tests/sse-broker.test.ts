import type { BaseEvent } from "@maw/shared/events"
import type { FastifyReply } from "fastify"
import { describe, expect, it } from "vitest"
import { SseBroker } from "../src/realtime/sse-broker"

function fakeReply(writes: string[]): FastifyReply {
  return {
    raw: {
      on: () => undefined,
      write: (chunk: string) => {
        writes.push(chunk)
        return true
      }
    }
  } as unknown as FastifyReply
}

describe("SseBroker", () => {
  it("publishes events as default SSE messages", () => {
    const writes: string[] = []
    const broker = new SseBroker()
    const event: BaseEvent = {
      id: "event_1",
      taskRoomId: "task_1",
      type: "task.created",
      actorType: "user",
      actorId: "user_local",
      timestamp: "2026-06-19T01:00:00.000Z",
      visibility: "public",
      payload: { title: "Hello" }
    }

    broker.addClient("task_1", fakeReply(writes))
    broker.publish(event)

    expect(writes).toEqual([`data: ${JSON.stringify(event)}\n\n`])
  })
})
