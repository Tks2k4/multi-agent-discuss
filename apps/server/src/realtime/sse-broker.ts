import type { BaseEvent } from "@maw/shared/events"
import type { FastifyReply } from "fastify"

export class SseBroker {
  private readonly clients = new Map<string, Set<FastifyReply>>()

  addClient(taskRoomId: string, reply: FastifyReply): void {
    if (!this.clients.has(taskRoomId)) this.clients.set(taskRoomId, new Set())
    this.clients.get(taskRoomId)!.add(reply)
    reply.raw.on("close", () => this.clients.get(taskRoomId)?.delete(reply))
  }

  publish(event: BaseEvent): void {
    const message = `data: ${JSON.stringify(event)}\n\n`
    for (const client of this.clients.get(event.taskRoomId) ?? []) {
      client.raw.write(message)
    }
  }
}

