import type { CreateTaskRoomRequest } from "@maw/shared/api"
import type { ActorType, BaseEvent } from "@maw/shared/events"
import { createId } from "@maw/shared/ids"
import { projectTaskRoomState } from "@maw/shared/room-state"
import type { FastifyInstance } from "fastify"
import type { ApprovalService } from "../approvals/approval-service.js"
import type { ArtifactService } from "../artifacts/artifact-service.js"
import { renderTaskReport } from "../artifacts/report-renderer.js"
import type { AgentRegistry } from "../registry/agent-registry.js"
import type { RoleRegistry } from "../registry/role-registry.js"
import type { TemplateRegistry } from "../registry/template-registry.js"
import type { SseBroker } from "../realtime/sse-broker.js"
import type { SessionManager } from "../sessions/session-manager.js"
import type { TaskRoomService } from "./task-room-service.js"

type StartAgentBody = {
  adapterId: string
  roleId?: string
  command?: string
  args?: string[]
  cwd?: string
  worktreePath?: string
  initialPrompt?: string
  agentId?: string
  displayName?: string
}

type SessionInputBody = {
  content: string
  actorType?: Extract<ActorType, "user" | "orchestrator">
  actorId?: string
}

type DecisionResolveBody = {
  selectedOptionId: string
}

export async function registerTaskRoomRoutes(
  app: FastifyInstance,
  taskRooms: TaskRoomService,
  sse: SseBroker,
  roles: RoleRegistry,
  templates: TemplateRegistry,
  artifacts: ArtifactService,
  approvals: ApprovalService,
  agents: AgentRegistry,
  sessions: SessionManager
): Promise<void> {
  app.get("/api/agents/adapters", async () => agents.list())
  app.get("/api/roles", async () => roles.list())
  app.get("/api/templates", async () => templates.list())

  app.get("/api/task-rooms", async () => taskRooms.list())

  app.post<{ Body: CreateTaskRoomRequest }>("/api/task-rooms", async request => {
    const room = taskRooms.create(request.body)
    const events = taskRooms.snapshot(room.id).events
    const createdEvent = events.at(-1)
    if (createdEvent) sse.publish(createdEvent)
    return room
  })

  app.get<{ Params: { id: string } }>("/api/task-rooms/:id/state", async (request, reply) => {
    try {
      const snapshot = taskRooms.snapshot(request.params.id)
      return projectTaskRoomState({
        taskRoom: snapshot.taskRoom,
        events: snapshot.events,
        sessions: taskRooms.runtimeSessions(request.params.id),
        approvals: approvals.listByTaskRoom(request.params.id)
      })
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("Task room not found:")) {
        return reply.code(404).send({ error: "Task room not found" })
      }
      throw error
    }
  })

  app.post<{ Params: { id: string; eventId: string }; Body: DecisionResolveBody }>(
    "/api/task-rooms/:id/decisions/:eventId/resolve",
    async (request, reply) => {
      let snapshot
      try {
        snapshot = taskRooms.snapshot(request.params.id)
      } catch (error) {
        if (error instanceof Error && error.message.startsWith("Task room not found:")) {
          return reply.code(404).send({ error: "Task room not found" })
        }
        throw error
      }

      const requested = snapshot.events.find(event => event.id === request.params.eventId)
      if (!requested || requested.type !== "decision.requested") {
        return reply.code(404).send({ error: "Decision request not found" })
      }
      if (!request.body.selectedOptionId) {
        return reply.code(400).send({ error: "selectedOptionId is required" })
      }
      if (!hasDecisionOption(requested, request.body.selectedOptionId)) {
        return reply.code(400).send({ error: "Decision option not found" })
      }

      const event: BaseEvent = {
        id: createId("event"),
        taskRoomId: request.params.id,
        type: "decision.resolved",
        actorType: "user",
        actorId: "user_local",
        timestamp: new Date().toISOString(),
        causationId: requested.id,
        visibility: "public",
        payload: {
          requestEventId: requested.id,
          selectedOptionId: request.body.selectedOptionId,
          resolvedBy: "user_local"
        }
      }
      taskRooms.appendEvent(event)
      sse.publish(event)
      return { event }
    }
  )

  app.get<{ Params: { id: string } }>("/api/task-rooms/:id/sessions", async request => {
    return sessions.list(request.params.id)
  })

  app.get<{ Params: { id: string; sessionId: string } }>(
    "/api/task-rooms/:id/sessions/:sessionId",
    async (request, reply) => {
      const session = sessions.status(request.params.sessionId)
      if (!session || session.taskRoomId !== request.params.id) {
        return reply.code(404).send({ error: "Session not found" })
      }
      return session
    }
  )

  app.post<{ Params: { id: string }; Body: StartAgentBody }>(
    "/api/task-rooms/:id/agents/start",
    async (request, reply) => {
      const adapter = agents.get(request.body.adapterId)
      const room = taskRooms.snapshot(request.params.id).taskRoom
      const role = request.body.roleId ? roles.list().find(candidate => candidate.id === request.body.roleId) : undefined
      if (request.body.roleId && !role) return reply.code(400).send({ error: `Role not found: ${request.body.roleId}` })

      const descriptor = agents.list().find(candidate => candidate.id === request.body.adapterId)
      const command = request.body.command ?? descriptor?.defaultCommand?.command
      if (!command) return reply.code(400).send({ error: `No command configured for adapter: ${request.body.adapterId}` })

      const args = request.body.args ?? descriptor?.defaultCommand?.args ?? []
      const cwd = request.body.cwd ?? request.body.worktreePath ?? room.workspacePath
      const rolePrompt = role?.system_prompt ?? ""
      const initialPrompt =
        request.body.initialPrompt ?? adapter.buildInitialPrompt({ rolePrompt, taskGoal: room.goal })
      const agentId = request.body.agentId ?? "agent_local"
      const displayName = request.body.displayName ?? role?.name ?? adapter.displayName

      const events = await sessions.start({
        taskRoomId: request.params.id,
        agentId,
        adapter,
        command,
        args,
        cwd,
        initialPrompt,
        roleId: role?.id ?? request.body.roleId,
        displayName,
        worktreePath: request.body.worktreePath,
        onEvent: (event: BaseEvent) => {
          taskRooms.appendEvent(event)
          sse.publish(event)
        }
      })
      const sessionId = events.find(event => event.type === "agent.started")?.payload.sessionId
      const session = typeof sessionId === "string" ? sessions.status(sessionId) : undefined

      return { status: "started", session, events }
    }
  )

  app.post<{ Params: { id: string; sessionId: string }; Body: SessionInputBody }>(
    "/api/task-rooms/:id/sessions/:sessionId/input",
    async (request, reply) => {
      const session = sessions.status(request.params.sessionId)
      if (!session || session.taskRoomId !== request.params.id) {
        return reply.code(404).send({ error: "Session not found" })
      }
      if (!request.body.content) return reply.code(400).send({ error: "Input content is required" })

      const events = sessions.sendInput(request.params.sessionId, {
        content: request.body.content,
        actorType: request.body.actorType,
        actorId: request.body.actorId
      })
      return { status: "sent", session: sessions.status(request.params.sessionId), events }
    }
  )

  app.post<{ Params: { id: string; sessionId: string } }>(
    "/api/task-rooms/:id/sessions/:sessionId/stop",
    async (request, reply) => {
      const session = sessions.status(request.params.sessionId)
      if (!session || session.taskRoomId !== request.params.id) {
        return reply.code(404).send({ error: "Session not found" })
      }

      const events = sessions.stop(request.params.sessionId)
      return { status: "stopped", session: sessions.status(request.params.sessionId), events }
    }
  )

  app.post<{ Params: { id: string } }>("/api/task-rooms/:id/report", async request => {
    const snapshot = taskRooms.snapshot(request.params.id)
    const markdown = renderTaskReport(snapshot.taskRoom, snapshot.events)
    const path = artifacts.writeReport(request.params.id, markdown)
    return { path }
  })

  app.get<{ Params: { id: string } }>("/api/task-rooms/:id", async request => {
    return taskRooms.snapshot(request.params.id)
  })

  app.get<{ Params: { id: string } }>("/events/task-rooms/:id", async (request, reply) => {
    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive"
    })
    reply.raw.write(": connected\n\n")
    sse.addClient(request.params.id, reply)
    reply.hijack()
  })
}

function hasDecisionOption(event: BaseEvent, optionId: string): boolean {
  const options = event.payload.options
  return (
    Array.isArray(options) &&
    options.some(option => {
      if (!option || typeof option !== "object" || Array.isArray(option)) return false
      return "id" in option && option.id === optionId
    })
  )
}
