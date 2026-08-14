import type { ActorType, BaseEvent, EventVisibility } from "@maw/shared/events"
import { createId } from "@maw/shared/ids"
import type { AgentAdapter } from "./adapters/agent-adapter.js"
import type { PtyFactory, PtyProcess } from "./pty-process.js"

export type StartSessionInput = {
  taskRoomId: string
  agentId: string
  adapter: AgentAdapter
  command: string
  args: string[]
  cwd: string
  initialPrompt: string
  roleId?: string
  displayName?: string
  worktreePath?: string
  onEvent?: (event: BaseEvent) => void
}

export type SessionStatus = "running" | "stopped"

export type SessionSnapshot = {
  id: string
  taskRoomId: string
  agentId: string
  adapterId: string
  command: string
  args: string[]
  cwd: string
  status: SessionStatus
  startedAt: string
  updatedAt: string
  exitCode?: number
  signal?: number
}

export type SendSessionInput = {
  content: string
  actorType?: Extract<ActorType, "user" | "orchestrator">
  actorId?: string
  visibility?: EventVisibility
}

type ManagedSession = SessionSnapshot & {
  adapter: AgentAdapter
  proc: PtyProcess
  record(event: BaseEvent): void
}

export class SessionManager {
  private readonly sessions = new Map<string, ManagedSession>()

  constructor(private readonly ptyFactory: PtyFactory) {}

  async start(input: StartSessionInput): Promise<BaseEvent[]> {
    const timestamp = new Date().toISOString()
    const sessionId = createId("pty")
    const proc = this.ptyFactory.spawn(input.command, input.args, {
      cwd: input.cwd,
      env: process.env
    })
    const events: BaseEvent[] = []
    const record = (event: BaseEvent) => {
      events.push(event)
      input.onEvent?.(event)
    }

    const session: ManagedSession = {
      id: sessionId,
      taskRoomId: input.taskRoomId,
      agentId: input.agentId,
      adapterId: input.adapter.id,
      command: input.command,
      args: input.args,
      cwd: input.cwd,
      status: "running",
      startedAt: timestamp,
      updatedAt: timestamp,
      adapter: input.adapter,
      proc,
      record
    }
    this.sessions.set(sessionId, session)

    record({
      id: createId("event"),
      taskRoomId: input.taskRoomId,
      type: "agent.started",
      actorType: "system",
      actorId: "session-manager",
      timestamp,
      visibility: "public",
      payload: {
        agentId: input.agentId,
        sessionId,
        adapterId: input.adapter.id,
        command: input.command,
        args: input.args,
        cwd: input.cwd,
        roleId: input.roleId,
        displayName: input.displayName,
        worktreePath: input.worktreePath
      }
    })

    proc.onData(chunk => {
      const parsed = input.adapter.parseOutput({
        taskRoomId: input.taskRoomId,
        agentId: input.agentId,
        chunk,
        timestamp: new Date().toISOString()
      })
      for (const event of parsed.events) {
        record({ ...event, payload: { ...event.payload, agentId: input.agentId, sessionId } })
      }
    })

    proc.onExit(exit => {
      this.markStopped(sessionId, "exit", exit)
    })

    proc.write(input.adapter.formatUserInput({ content: input.initialPrompt }))
    return events
  }

  list(taskRoomId?: string): SessionSnapshot[] {
    return [...this.sessions.values()]
      .filter(session => !taskRoomId || session.taskRoomId === taskRoomId)
      .map(session => this.snapshot(session))
  }

  status(sessionId: string): SessionSnapshot | undefined {
    const session = this.sessions.get(sessionId)
    return session ? this.snapshot(session) : undefined
  }

  sendInput(sessionId: string, input: SendSessionInput): BaseEvent[] {
    const session = this.requireSession(sessionId)
    session.proc.write(session.adapter.formatUserInput({ content: input.content }))
    session.updatedAt = new Date().toISOString()

    const event: BaseEvent = {
      id: createId("event"),
      taskRoomId: session.taskRoomId,
      type: "message.user",
      actorType: input.actorType ?? "user",
      actorId: input.actorId ?? "user",
      timestamp: session.updatedAt,
      visibility: input.visibility ?? "public",
      payload: {
        format: "markdown",
        agentId: session.agentId,
        sessionId,
        content: input.content
      }
    }
    session.record(event)
    return [event]
  }

  stop(sessionId: string): BaseEvent[] {
    const session = this.requireSession(sessionId)
    if (session.status === "stopped") return []
    session.proc.kill()
    return this.markStopped(sessionId, "requested")
  }

  private markStopped(
    sessionId: string,
    reason: "requested" | "exit",
    exit?: { exitCode: number; signal?: number }
  ): BaseEvent[] {
    const session = this.sessions.get(sessionId)
    if (!session || session.status === "stopped") return []

    const timestamp = new Date().toISOString()
    session.status = "stopped"
    session.updatedAt = timestamp
    if (exit) {
      session.exitCode = exit.exitCode
      session.signal = exit.signal
    }

    const event: BaseEvent = {
      id: createId("event"),
      taskRoomId: session.taskRoomId,
      type: "agent.stopped",
      actorType: "system",
      actorId: "session-manager",
      timestamp,
      visibility: "public",
      payload: {
        agentId: session.agentId,
        sessionId,
        reason,
        exitCode: exit?.exitCode,
        signal: exit?.signal
      }
    }
    session.record(event)
    return [event]
  }

  private requireSession(sessionId: string): ManagedSession {
    const session = this.sessions.get(sessionId)
    if (!session) throw new Error(`PTY session not found: ${sessionId}`)
    return session
  }

  private snapshot(session: ManagedSession): SessionSnapshot {
    return {
      id: session.id,
      taskRoomId: session.taskRoomId,
      agentId: session.agentId,
      adapterId: session.adapterId,
      command: session.command,
      args: [...session.args],
      cwd: session.cwd,
      status: session.status,
      startedAt: session.startedAt,
      updatedAt: session.updatedAt,
      exitCode: session.exitCode,
      signal: session.signal
    }
  }
}