export type ActorType = "user" | "agent" | "orchestrator" | "system"
export type EventVisibility = "public" | "private" | "debug"

export type EventType =
  | "task.created"
  | "task.started"
  | "task.phase_changed"
  | "task.completed"
  | "task.cancelled"
  | "agent.added"
  | "agent.started"
  | "agent.status_changed"
  | "agent.stopped"
  | "message.user"
  | "message.agent"
  | "pty.output"
  | "orchestrator.turn_assigned"
  | "orchestrator.summary_created"
  | "decision.requested"
  | "decision.resolved"
  | "approval.requested"
  | "approval.resolved"
  | "worktree.created"
  | "worktree.diff_updated"
  | "worktree.patch_created"
  | "worktree.merged"
  | "worktree.discarded"
  | "artifact.created"
  | "artifact.updated"
  | "error.raised"

export type BaseEvent<TPayload extends Record<string, unknown> = Record<string, unknown>> = {
  id: string
  taskRoomId: string
  type: EventType
  actorType: ActorType
  actorId: string
  timestamp: string
  correlationId?: string
  causationId?: string
  visibility: EventVisibility
  payload: TPayload
}

export type MessageIntent =
  | "proposal"
  | "critique"
  | "question"
  | "answer"
  | "status"
  | "summary"
  | "risk"
  | "decision_request"

export type AgentMessagePayload = {
  format: "markdown"
  roleId: string
  roleName: string
  intent: MessageIntent
  content: string
  references?: Array<{
    type: "event" | "file" | "artifact" | "url"
    target: string
    label?: string
  }>
  suggestedNextActions?: string[]
  structured?: boolean
}

const publicTimelineEvents: ReadonlySet<EventType> = new Set([
  "message.user",
  "message.agent",
  "orchestrator.summary_created",
  "decision.requested",
  "decision.resolved",
  "approval.requested",
  "approval.resolved",
  "artifact.created",
  "artifact.updated",
  "worktree.patch_created",
  "worktree.merged",
  "worktree.discarded",
  "error.raised"
])

export function isPublicTimelineEvent(type: EventType): boolean {
  return publicTimelineEvents.has(type)
}
