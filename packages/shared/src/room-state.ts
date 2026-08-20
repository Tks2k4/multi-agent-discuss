import type { Approval } from "./approvals.js"
import type { BaseEvent } from "./events.js"
import { isPublicTimelineEvent } from "./events.js"
import type { TaskRoom } from "./task-room.js"

export type RuntimeSessionStatus = "running" | "stopped"

export type RuntimeSessionSummary = {
  id: string
  taskRoomId: string
  agentId: string
  adapterId: string
  command: string
  args: string[]
  cwd: string
  status: RuntimeSessionStatus
  startedAt: string
  updatedAt: string
  exitCode?: number
  signal?: number
}

export type DecisionOption = {
  id: string
  label: string
  description?: string
}

export type DecisionProjection = {
  requestEventId: string
  resolvedEventId?: string
  taskRoomId: string
  title: string
  reason: string
  blocking: boolean
  status: "pending" | "resolved"
  defaultOptionId?: string
  options: DecisionOption[]
  selectedOptionId?: string
  resolvedBy?: string
  resolvedAt?: string
}

export type TerminalChunk = {
  eventId: string
  timestamp: string
  agentId?: string
  sessionId?: string
  chunk: string
}

export type ArtifactSummary = {
  eventId: string
  title: string
  path: string
  timestamp: string
}

export type DiffSummary = {
  eventId: string
  title: string
  summary: string
  timestamp: string
}

export type DiffStat = {
  filesChanged: number
  insertions: number
  deletions: number
}

export type WorktreeSummary = {
  agentId: string
  path: string
  createdAt: string
  diffStat?: DiffStat
  diffUpdatedAt?: string
  patchPath?: string
  merged?: boolean
  discarded?: boolean
}

export type TaskRoomState = {
  taskRoom: TaskRoom
  events: BaseEvent[]
  timelineEvents: BaseEvent[]
  sessions: RuntimeSessionSummary[]
  decisions: DecisionProjection[]
  approvals: Approval[]
  artifacts: ArtifactSummary[]
  terminalChunks: TerminalChunk[]
  diffSummaries: DiffSummary[]
  worktrees: WorktreeSummary[]
}

export type ProjectTaskRoomStateInput = {
  taskRoom: TaskRoom
  events: BaseEvent[]
  sessions: RuntimeSessionSummary[]
  approvals: Approval[]
}

export function projectTaskRoomState(input: ProjectTaskRoomStateInput): TaskRoomState {
  return {
    taskRoom: input.taskRoom,
    events: input.events,
    timelineEvents: input.events.filter(event => isPublicTimelineEvent(event.type)),
    sessions: input.sessions,
    decisions: projectDecisions(input.events),
    approvals: input.approvals,
    artifacts: projectArtifacts(input.events),
    terminalChunks: projectTerminalChunks(input.events),
    diffSummaries: projectDiffSummaries(input.events),
    worktrees: projectWorktrees(input.events)
  }
}

function projectDecisions(events: BaseEvent[]): DecisionProjection[] {
  const resolvedByRequestId = new Map<string, BaseEvent>()
  for (const event of events) {
    if (event.type !== "decision.resolved") continue
    const requestEventId = stringPayload(event.payload, "requestEventId") ?? stringPayload(event.payload, "decisionEventId")
    if (requestEventId) resolvedByRequestId.set(requestEventId, event)
  }

  return events.filter(event => event.type === "decision.requested").map(event => {
    const resolved = resolvedByRequestId.get(event.id)
    const selectedOptionId = resolved ? stringPayload(resolved.payload, "selectedOptionId") : undefined
    const resolvedBy = resolved ? stringPayload(resolved.payload, "resolvedBy") : undefined
    return {
      requestEventId: event.id,
      resolvedEventId: resolved?.id,
      taskRoomId: event.taskRoomId,
      title: stringPayload(event.payload, "title") ?? "Decision",
      reason: stringPayload(event.payload, "reason") ?? "",
      blocking: booleanPayload(event.payload, "blocking") ?? false,
      status: resolved ? "resolved" : "pending",
      defaultOptionId: stringPayload(event.payload, "defaultOptionId"),
      options: optionPayload(event.payload, "options"),
      selectedOptionId,
      resolvedBy,
      resolvedAt: resolved?.timestamp
    }
  })
}

function projectTerminalChunks(events: BaseEvent[]): TerminalChunk[] {
  return events
    .filter(event => event.type === "pty.output")
    .map(event => {
      const chunk = stringPayload(event.payload, "chunk")
      if (!chunk) return undefined
      const terminalChunk: TerminalChunk = {
        eventId: event.id,
        timestamp: event.timestamp,
        chunk
      }
      const agentId = stringPayload(event.payload, "agentId")
      const sessionId = stringPayload(event.payload, "sessionId")
      if (agentId) terminalChunk.agentId = agentId
      if (sessionId) terminalChunk.sessionId = sessionId
      return terminalChunk
    })
    .filter((chunk): chunk is TerminalChunk => chunk !== undefined)
}

function projectArtifacts(events: BaseEvent[]): ArtifactSummary[] {
  return events
    .filter(event => event.type === "artifact.created" || event.type === "artifact.updated")
    .map(event => {
      const path = stringPayload(event.payload, "path")
      if (!path) return undefined
      return {
        eventId: event.id,
        title: stringPayload(event.payload, "title") ?? "Artifact",
        path,
        timestamp: event.timestamp
      }
    })
    .filter((artifact): artifact is ArtifactSummary => artifact !== undefined)
}

function projectDiffSummaries(events: BaseEvent[]): DiffSummary[] {
  return events.filter(event => event.type === "worktree.diff_updated").map((event, index) => {
    const diffStat = recordPayload(event.payload, "diffStat") ?? event.payload
    const filesChanged = numberPayload(diffStat, "filesChanged") ?? numberPayload(diffStat, "files")
    const insertions = numberPayload(diffStat, "insertions") ?? numberPayload(diffStat, "added")
    const deletions = numberPayload(diffStat, "deletions") ?? numberPayload(diffStat, "removed")
    return {
      eventId: event.id,
      title: stringPayload(event.payload, "title") ?? `Diff ${index + 1}`,
      summary: stringPayload(event.payload, "summary") ?? formatDiffSummary(filesChanged, insertions, deletions),
      timestamp: event.timestamp
    }
  })
}

function projectWorktrees(events: BaseEvent[]): WorktreeSummary[] {
  const worktrees = new Map<string, WorktreeSummary>()

  for (const event of events) {
    const agentId = stringPayload(event.payload, "agentId")
    if (!agentId) continue

    if (event.type === "worktree.created") {
      const path = stringPayload(event.payload, "path")
      if (!path) continue
      worktrees.set(agentId, { agentId, path, createdAt: event.timestamp })
      continue
    }

    const worktree = worktrees.get(agentId)
    if (!worktree) continue

    if (event.type === "worktree.diff_updated") {
      const diffStat = recordPayload(event.payload, "diffStat") ?? event.payload
      worktree.diffStat = {
        filesChanged: numberPayload(diffStat, "filesChanged") ?? numberPayload(diffStat, "files") ?? 0,
        insertions: numberPayload(diffStat, "insertions") ?? numberPayload(diffStat, "added") ?? 0,
        deletions: numberPayload(diffStat, "deletions") ?? numberPayload(diffStat, "removed") ?? 0
      }
      worktree.diffUpdatedAt = event.timestamp
      worktree.patchPath = stringPayload(event.payload, "patchPath") ?? worktree.patchPath
    } else if (event.type === "worktree.patch_created") {
      worktree.patchPath = stringPayload(event.payload, "patchPath") ?? worktree.patchPath
    } else if (event.type === "worktree.merged") {
      worktree.merged = true
    } else if (event.type === "worktree.discarded") {
      worktree.discarded = true
    }
  }

  return [...worktrees.values()]
}

function optionPayload(payload: Record<string, unknown>, key: string): DecisionOption[] {
  const options = payload[key]
  if (!Array.isArray(options)) return []
  return options
    .map(option => {
      if (!isRecord(option)) return undefined
      const id = stringPayload(option, "id")
      if (!id) return undefined
      const decisionOption: DecisionOption = {
        id,
        label: stringPayload(option, "label") ?? id
      }
      const description = stringPayload(option, "description")
      if (description) decisionOption.description = description
      return decisionOption
    })
    .filter((option): option is DecisionOption => option !== undefined)
}

function formatDiffSummary(filesChanged?: number, insertions?: number, deletions?: number): string {
  if (filesChanged === undefined && insertions === undefined && deletions === undefined) return "Diff updated"
  return [
    filesChanged === undefined ? undefined : `${filesChanged} ${plural(filesChanged, "file")} changed`,
    insertions === undefined ? undefined : `${insertions} ${plural(insertions, "insertion")}`,
    deletions === undefined ? undefined : `${deletions} ${plural(deletions, "deletion")}`
  ]
    .filter((part): part is string => part !== undefined)
    .join(", ")
}

function plural(count: number, singular: string): string {
  return count === 1 ? singular : `${singular}s`
}

function stringPayload(payload: Record<string, unknown>, key: string): string | undefined {
  const value = payload[key]
  return typeof value === "string" && value.length > 0 ? value : undefined
}

function numberPayload(payload: Record<string, unknown>, key: string): number | undefined {
  const value = payload[key]
  return typeof value === "number" ? value : undefined
}

function booleanPayload(payload: Record<string, unknown>, key: string): boolean | undefined {
  const value = payload[key]
  return typeof value === "boolean" ? value : undefined
}

function recordPayload(payload: Record<string, unknown>, key: string): Record<string, unknown> | undefined {
  const value = payload[key]
  return isRecord(value) ? value : undefined
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
}