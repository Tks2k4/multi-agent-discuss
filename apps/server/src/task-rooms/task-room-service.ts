import type { CreateTaskRoomRequest, TaskRoomSnapshot } from "@maw/shared/api"
import type { BaseEvent } from "@maw/shared/events"
import { createId } from "@maw/shared/ids"
import type { RuntimeSessionStatus, RuntimeSessionSummary } from "@maw/shared/room-state"
import type { TaskRoom } from "@maw/shared/task-room"
import type { AppDatabase } from "../db/connection.js"
import type { EventStore } from "../events/event-store.js"

export class TaskRoomService {
  constructor(
    private readonly db: AppDatabase,
    private readonly events: EventStore
  ) {}

  create(input: CreateTaskRoomRequest): TaskRoom {
    const now = new Date().toISOString()
    const room: TaskRoom = {
      id: createId("task"),
      title: input.title,
      goal: input.goal,
      templateId: input.templateId,
      status: "Draft",
      workspacePath: input.workspacePath,
      createdAt: now,
      updatedAt: now
    }

    const insertRoom = this.db.prepare(
      `INSERT INTO task_rooms (
        id, title, goal, template_id, status, workspace_path, created_at, updated_at
      ) VALUES (
        @id, @title, @goal, @templateId, @status, @workspacePath, @createdAt, @updatedAt
      )`
    )

    const transaction = this.db.transaction(() => {
      insertRoom.run(room)
      this.events.append({
        id: createId("event"),
        taskRoomId: room.id,
        type: "task.created",
        actorType: "user",
        actorId: "user_local",
        timestamp: now,
        visibility: "public",
        payload: { title: room.title, goal: room.goal, templateId: room.templateId }
      })
    })

    transaction()
    return room
  }

  appendEvent(event: BaseEvent): void {
    const transaction = this.db.transaction(() => {
      this.events.append(event)
      this.applyRuntimeState(event)
    })
    transaction()
  }

  list(): TaskRoom[] {
    const rows = this.db.prepare("SELECT * FROM task_rooms ORDER BY updated_at DESC").all() as TaskRoomRow[]
    return rows.map(rowToTaskRoom)
  }

  snapshot(taskRoomId: string): TaskRoomSnapshot {
    const row = this.db.prepare("SELECT * FROM task_rooms WHERE id = ?").get(taskRoomId) as TaskRoomRow | undefined
    if (!row) throw new Error(`Task room not found: ${taskRoomId}`)
    return {
      taskRoom: rowToTaskRoom(row),
      events: this.events.listByTaskRoom(taskRoomId)
    }
  }

  runtimeSessions(taskRoomId: string): RuntimeSessionSummary[] {
    const rows = this.db
      .prepare("SELECT * FROM pty_sessions WHERE task_room_id = ? ORDER BY started_at ASC")
      .all(taskRoomId) as PtySessionRow[]
    return rows.map(rowToRuntimeSession)
  }

  private applyRuntimeState(event: BaseEvent): void {
    if (event.type === "agent.started") this.persistAgentStarted(event)
    if (event.type === "message.user") this.persistAgentActivity(event)
    if (event.type === "pty.output") this.persistPtyOutput(event)
    if (event.type === "agent.stopped") this.persistAgentStopped(event)
    if (event.type === "worktree.created") this.persistWorktreeCreated(event)
    if (event.type === "worktree.diff_updated") this.persistWorktreeDiff(event)
  }

  private persistAgentStarted(event: BaseEvent): void {
    const payload = event.payload
    const agentId = stringValue(payload, "agentId")
    const sessionId = stringValue(payload, "sessionId")
    if (!agentId || !sessionId) return

    const adapterId = stringValue(payload, "adapterId", "unknown")
    const roleId = stringValue(payload, "roleId", "unknown")
    const displayName = stringValue(payload, "displayName", agentId)
    const command = stringValue(payload, "command", "")
    const args = stringArrayValue(payload, "args")
    const cwd = stringValue(payload, "cwd", "")
    const worktreePath = stringValue(payload, "worktreePath") ?? null

    this.db
      .prepare(
        `INSERT INTO agents (
          id, task_room_id, adapter_id, role_id, display_name, status, worktree_path,
          pty_session_id, created_at, updated_at
        ) VALUES (
          @agentId, @taskRoomId, @adapterId, @roleId, @displayName, 'ready', @worktreePath,
          @sessionId, @timestamp, @timestamp
        )
        ON CONFLICT(id) DO UPDATE SET
          task_room_id = excluded.task_room_id,
          adapter_id = excluded.adapter_id,
          role_id = excluded.role_id,
          display_name = excluded.display_name,
          status = excluded.status,
          worktree_path = excluded.worktree_path,
          pty_session_id = excluded.pty_session_id,
          updated_at = excluded.updated_at`
      )
      .run({
        agentId,
        taskRoomId: event.taskRoomId,
        adapterId,
        roleId,
        displayName,
        worktreePath,
        sessionId,
        timestamp: event.timestamp
      })

    this.db
      .prepare(
        `INSERT INTO pty_sessions (
          id, task_room_id, agent_id, adapter_id, command_json, cwd, status,
          started_at, stopped_at, last_output_at
        ) VALUES (
          @sessionId, @taskRoomId, @agentId, @adapterId, @commandJson, @cwd, 'running',
          @timestamp, NULL, NULL
        )
        ON CONFLICT(id) DO UPDATE SET
          task_room_id = excluded.task_room_id,
          agent_id = excluded.agent_id,
          adapter_id = excluded.adapter_id,
          command_json = excluded.command_json,
          cwd = excluded.cwd,
          status = excluded.status,
          stopped_at = NULL`
      )
      .run({
        sessionId,
        taskRoomId: event.taskRoomId,
        agentId,
        adapterId,
        commandJson: JSON.stringify({ command, args }),
        cwd,
        timestamp: event.timestamp
      })
  }

  private persistAgentActivity(event: BaseEvent): void {
    const payload = event.payload
    const agentId = stringValue(payload, "agentId")
    const sessionId = stringValue(payload, "sessionId")

    if (agentId) {
      this.db.prepare("UPDATE agents SET status = 'busy', updated_at = ? WHERE id = ?").run(event.timestamp, agentId)
    }
    if (sessionId) {
      this.db.prepare("UPDATE pty_sessions SET status = 'running' WHERE id = ?").run(sessionId)
    }
  }

  private persistPtyOutput(event: BaseEvent): void {
    const payload = event.payload
    const agentId = stringValue(payload, "agentId", event.actorType === "agent" ? event.actorId : undefined)
    const sessionId = stringValue(payload, "sessionId")

    if (agentId) {
      this.db.prepare("UPDATE agents SET status = 'busy', updated_at = ? WHERE id = ?").run(event.timestamp, agentId)
    }
    if (sessionId) {
      this.db
        .prepare("UPDATE pty_sessions SET status = 'running', last_output_at = ? WHERE id = ?")
        .run(event.timestamp, sessionId)
    }
  }

  private persistAgentStopped(event: BaseEvent): void {
    const payload = event.payload
    const agentId = stringValue(payload, "agentId")
    const sessionId = stringValue(payload, "sessionId")

    if (agentId) {
      this.db.prepare("UPDATE agents SET status = 'stopped', updated_at = ? WHERE id = ?").run(event.timestamp, agentId)
    }
    if (sessionId) {
      this.db.prepare("UPDATE pty_sessions SET status = 'stopped', stopped_at = ? WHERE id = ?").run(event.timestamp, sessionId)
    }
  }

  private persistWorktreeCreated(event: BaseEvent): void {
    const payload = event.payload
    const agentId = stringValue(payload, "agentId")
    const path = stringValue(payload, "path")
    if (!agentId || !path) return

    this.db
      .prepare(
        `INSERT INTO worktree_snapshots (
          id, task_room_id, agent_id, path, git_base_ref, diff_stat_json, last_scan_at
        ) VALUES (
          @id, @taskRoomId, @agentId, @path, @baseRef, '{}', @timestamp
        )
        ON CONFLICT(id) DO UPDATE SET
          task_room_id = excluded.task_room_id,
          agent_id = excluded.agent_id,
          path = excluded.path,
          git_base_ref = excluded.git_base_ref,
          last_scan_at = excluded.last_scan_at`
      )
      .run({
        id: `${event.taskRoomId}:${agentId}`,
        taskRoomId: event.taskRoomId,
        agentId,
        path,
        baseRef: stringValue(payload, "baseRef", "HEAD") ?? "HEAD",
        timestamp: event.timestamp
      })
  }

  private persistWorktreeDiff(event: BaseEvent): void {
    const payload = event.payload
    const agentId = stringValue(payload, "agentId")
    if (!agentId) return
    const diffStat = recordValue(payload, "diffStat") ?? payload
    const filesChanged = numberValue(diffStat, "filesChanged") ?? numberValue(diffStat, "files") ?? 0
    const insertions = numberValue(diffStat, "insertions") ?? numberValue(diffStat, "added") ?? 0
    const deletions = numberValue(diffStat, "deletions") ?? numberValue(diffStat, "removed") ?? 0

    this.db
      .prepare(
        `UPDATE worktree_snapshots
         SET diff_stat_json = @diffStatJson, last_scan_at = @timestamp
         WHERE task_room_id = @taskRoomId AND agent_id = @agentId`
      )
      .run({
        diffStatJson: JSON.stringify({ filesChanged, insertions, deletions }),
        timestamp: event.timestamp,
        taskRoomId: event.taskRoomId,
        agentId
      })
  }

  recoverStaleSessions(): BaseEvent[] {
    const rows = this.db
      .prepare("SELECT id, task_room_id, agent_id FROM pty_sessions WHERE status = 'running'")
      .all() as Array<{ id: string; task_room_id: string; agent_id: string | null }>

    const timestamp = new Date().toISOString()
    const events: BaseEvent[] = []

    for (const row of rows) {
      this.db
        .prepare("UPDATE pty_sessions SET status = 'stopped', stopped_at = ? WHERE id = ?")
        .run(timestamp, row.id)
      if (row.agent_id) {
        this.db.prepare("UPDATE agents SET status = 'stopped', updated_at = ? WHERE id = ?").run(timestamp, row.agent_id)
      }

      const event: BaseEvent = {
        id: createId("event"),
        taskRoomId: row.task_room_id,
        type: "agent.stopped",
        actorType: "system",
        actorId: "recovery",
        timestamp,
        visibility: "public",
        payload: {
          agentId: row.agent_id ?? undefined,
          sessionId: row.id,
          reason: "crash"
        }
      }
      this.events.append(event)
      events.push(event)
    }

    return events
  }
}

type TaskRoomRow = {
  id: string
  title: string
  goal: string
  template_id: string
  status: TaskRoom["status"]
  workspace_path: string
  created_at: string
  updated_at: string
}

type PtySessionRow = {
  id: string
  task_room_id: string
  agent_id: string
  adapter_id: string
  command_json: string
  cwd: string
  status: string
  started_at: string
  stopped_at: string | null
  last_output_at: string | null
}

function rowToTaskRoom(row: TaskRoomRow): TaskRoom {
  return {
    id: row.id,
    title: row.title,
    goal: row.goal,
    templateId: row.template_id,
    status: row.status,
    workspacePath: row.workspace_path,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function rowToRuntimeSession(row: PtySessionRow): RuntimeSessionSummary {
  const command = parseCommand(row.command_json)
  return {
    id: row.id,
    taskRoomId: row.task_room_id,
    agentId: row.agent_id,
    adapterId: row.adapter_id,
    command: command.command,
    args: command.args,
    cwd: row.cwd,
    status: runtimeSessionStatus(row.status),
    startedAt: row.started_at,
    updatedAt: row.stopped_at ?? row.last_output_at ?? row.started_at
  }
}

function parseCommand(commandJson: string): { command: string; args: string[] } {
  try {
    const parsed = JSON.parse(commandJson) as Record<string, unknown>
    return {
      command: stringValue(parsed, "command") ?? "",
      args: stringArrayValue(parsed, "args")
    }
  } catch {
    return { command: "", args: [] }
  }
}

function runtimeSessionStatus(value: string): RuntimeSessionStatus {
  return value === "stopped" ? "stopped" : "running"
}

function stringValue(payload: Record<string, unknown>, key: string, fallback?: string): string | undefined {
  const value = payload[key]
  return typeof value === "string" && value.length > 0 ? value : fallback
}

function stringArrayValue(payload: Record<string, unknown>, key: string): string[] {
  const value = payload[key]
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []
}

function numberValue(payload: Record<string, unknown>, key: string): number | undefined {
  const value = payload[key]
  return typeof value === "number" ? value : undefined
}

function recordValue(payload: Record<string, unknown>, key: string): Record<string, unknown> | undefined {
  const value = payload[key]
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined
}