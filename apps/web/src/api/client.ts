import type { AgentAdapterDescriptor } from "@maw/shared/agents"
import type { CreateTaskRoomRequest, TaskRoomSnapshot, TaskRoomState, WorktreeDiffResponse } from "@maw/shared/api"
import type { Approval } from "@maw/shared/approvals"
import type { BaseEvent } from "@maw/shared/events"
import type { DiffStat } from "@maw/shared/room-state"
import type { TaskRoom } from "@maw/shared/task-room"

export type RoleCardDto = {
  id: string
  name: string
  description: string
  default_agent_adapter?: string
}

export type TaskTemplateDto = {
  id: string
  name: string
  description?: string
  default_workspace_strategy?: string
  roles: Array<{ role_id: string; required: boolean }>
  phases: string[]
}

export type RuntimeSessionDto = {
  id: string
  taskRoomId: string
  agentId: string
  adapterId: string
  command: string
  args: string[]
  cwd: string
  status: "running" | "stopped"
  startedAt: string
  updatedAt: string
  exitCode?: number
  signal?: number
}

export type StartAgentSessionRequest = {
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

export type RuntimeActionResponse = {
  status: string
  session?: RuntimeSessionDto
  events: Array<{ type: string; payload?: Record<string, unknown> }>
}

export type WorktreeInfoDto = {
  taskRoomId: string
  agentId: string
  path: string
}

export type WorktreePatchResponse = {
  agentId: string
  path: string
  patch: string
}

export type ApprovalResolveStatus = "approved" | "rejected" | "modified"

export async function listTaskRooms(): Promise<TaskRoom[]> {
  const res = await fetch("/api/task-rooms")
  if (!res.ok) throw new Error(`Failed to list task rooms: ${res.status}`)
  return res.json() as Promise<TaskRoom[]>
}

export async function createTaskRoom(input: CreateTaskRoomRequest): Promise<TaskRoom> {
  const res = await fetch("/api/task-rooms", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input)
  })
  if (!res.ok) throw new Error(`Failed to create task room: ${res.status}`)
  return res.json() as Promise<TaskRoom>
}

export async function getTaskRoom(id: string): Promise<TaskRoomSnapshot> {
  const res = await fetch(`/api/task-rooms/${id}`)
  if (!res.ok) throw new Error(`Failed to get task room: ${res.status}`)
  return res.json() as Promise<TaskRoomSnapshot>
}

export async function getTaskRoomState(id: string): Promise<TaskRoomState> {
  const res = await fetch(`/api/task-rooms/${id}/state`)
  if (!res.ok) throw new Error(`Failed to get task room state: ${res.status}`)
  return res.json() as Promise<TaskRoomState>
}

export async function listRoles(): Promise<RoleCardDto[]> {
  const res = await fetch("/api/roles")
  if (!res.ok) throw new Error(`Failed to list roles: ${res.status}`)
  return res.json() as Promise<RoleCardDto[]>
}

export async function listTemplates(): Promise<TaskTemplateDto[]> {
  const res = await fetch("/api/templates")
  if (!res.ok) throw new Error(`Failed to list templates: ${res.status}`)
  return res.json() as Promise<TaskTemplateDto[]>
}

export async function listAgentAdapters(): Promise<AgentAdapterDescriptor[]> {
  const res = await fetch("/api/agents/adapters")
  if (!res.ok) throw new Error(`Failed to list agent adapters: ${res.status}`)
  return res.json() as Promise<AgentAdapterDescriptor[]>
}

export async function listSessions(taskRoomId: string): Promise<RuntimeSessionDto[]> {
  const res = await fetch(`/api/task-rooms/${taskRoomId}/sessions`)
  if (!res.ok) throw new Error(`Failed to list sessions: ${res.status}`)
  return res.json() as Promise<RuntimeSessionDto[]>
}

export async function startAgentSession(
  taskRoomId: string,
  input: StartAgentSessionRequest
): Promise<RuntimeActionResponse> {
  const res = await fetch(`/api/task-rooms/${taskRoomId}/agents/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input)
  })
  if (!res.ok) throw new Error(`Failed to start agent session: ${res.status}`)
  return res.json() as Promise<RuntimeActionResponse>
}

export async function sendSessionInput(
  taskRoomId: string,
  sessionId: string,
  content: string
): Promise<RuntimeActionResponse> {
  const res = await fetch(`/api/task-rooms/${taskRoomId}/sessions/${sessionId}/input`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content })
  })
  if (!res.ok) throw new Error(`Failed to send session input: ${res.status}`)
  return res.json() as Promise<RuntimeActionResponse>
}

export async function stopSession(taskRoomId: string, sessionId: string): Promise<RuntimeActionResponse> {
  const res = await fetch(`/api/task-rooms/${taskRoomId}/sessions/${sessionId}/stop`, { method: "POST" })
  if (!res.ok) throw new Error(`Failed to stop session: ${res.status}`)
  return res.json() as Promise<RuntimeActionResponse>
}

export async function listWorktrees(taskRoomId: string): Promise<WorktreeInfoDto[]> {
  const res = await fetch(`/api/task-rooms/${taskRoomId}/worktrees`)
  if (!res.ok) throw new Error(`Failed to list worktrees: ${res.status}`)
  return res.json() as Promise<WorktreeInfoDto[]>
}

export async function createWorktree(
  taskRoomId: string,
  agentId: string,
  baseRef?: string
): Promise<{ agentId: string; path: string }> {
  const res = await fetch(`/api/task-rooms/${taskRoomId}/worktrees`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ agentId, baseRef })
  })
  if (!res.ok) throw new Error(`Failed to create worktree: ${res.status}`)
  return res.json() as Promise<{ agentId: string; path: string }>
}

export async function scanWorktreeDiff(taskRoomId: string, agentId: string): Promise<WorktreeDiffResponse> {
  const res = await fetch(`/api/task-rooms/${taskRoomId}/worktrees/${agentId}/diff`, { method: "POST" })
  if (!res.ok) throw new Error(`Failed to scan worktree diff: ${res.status}`)
  return res.json() as Promise<WorktreeDiffResponse>
}

export async function getWorktreePatch(taskRoomId: string, agentId: string): Promise<WorktreePatchResponse> {
  const res = await fetch(`/api/task-rooms/${taskRoomId}/worktrees/${agentId}/diff`)
  if (!res.ok) throw new Error(`Failed to get worktree patch: ${res.status}`)
  return res.json() as Promise<WorktreePatchResponse>
}

export async function requestWorktreeMerge(taskRoomId: string, agentId: string): Promise<{ status: string; approval?: Approval }> {
  const res = await fetch(`/api/task-rooms/${taskRoomId}/worktrees/${agentId}/merge`, { method: "POST" })
  if (!res.ok) throw new Error(`Failed to request worktree merge: ${res.status}`)
  return res.json() as Promise<{ status: string; approval?: Approval }>
}

export async function discardWorktree(taskRoomId: string, agentId: string): Promise<{ ok: boolean }> {
  const res = await fetch(`/api/task-rooms/${taskRoomId}/worktrees/${agentId}/discard`, { method: "POST" })
  if (!res.ok) throw new Error(`Failed to discard worktree: ${res.status}`)
  return res.json() as Promise<{ ok: boolean }>
}

export async function resolveApproval(
  taskRoomId: string,
  approvalId: string,
  status: ApprovalResolveStatus
): Promise<{ approval: Approval; event: { type: string } }> {
  const res = await fetch(`/api/task-rooms/${taskRoomId}/approvals/${approvalId}/resolve`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status })
  })
  if (!res.ok) throw new Error(`Failed to resolve approval: ${res.status}`)
  return res.json() as Promise<{ approval: Approval; event: { type: string } }>
}

export async function exportTaskRoom(
  taskRoomId: string
): Promise<{ exportedAt: string; taskRoom: TaskRoom; events: BaseEvent[] }> {
  const res = await fetch(`/api/task-rooms/${taskRoomId}/export`)
  if (!res.ok) throw new Error(`Failed to export task room: ${res.status}`)
  return res.json() as Promise<{ exportedAt: string; taskRoom: TaskRoom; events: BaseEvent[] }>
}

export type { DiffStat }
