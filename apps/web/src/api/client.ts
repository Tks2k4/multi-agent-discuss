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

export const TOKEN_STORAGE_KEY = "maw_token"

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  const storedToken = sessionStorage.getItem(TOKEN_STORAGE_KEY)
  if (storedToken) headers.set("Authorization", `Bearer ${storedToken}`)

  // Keep plain GETs as single-argument fetch calls (no empty headers/init object).
  const hasCustomHeaders = [...headers.keys()].length > 0
  const res =
    hasCustomHeaders || Object.keys(init).length > 0
      ? await fetch(path, { ...init, headers })
      : await fetch(path)
  if (!res.ok) throw new Error(`Request failed: ${res.status}`)
  return res.json() as Promise<T>
}

export async function listTaskRooms(): Promise<TaskRoom[]> {
  return request("/api/task-rooms")
}

export async function createTaskRoom(input: CreateTaskRoomRequest): Promise<TaskRoom> {
  return request("/api/task-rooms", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input)
  })
}

export async function getTaskRoom(id: string): Promise<TaskRoomSnapshot> {
  return request(`/api/task-rooms/${id}`)
}

export async function getTaskRoomState(id: string): Promise<TaskRoomState> {
  return request(`/api/task-rooms/${id}/state`)
}

export async function listRoles(): Promise<RoleCardDto[]> {
  return request("/api/roles")
}

export async function listTemplates(): Promise<TaskTemplateDto[]> {
  return request("/api/templates")
}

export async function listAgentAdapters(): Promise<AgentAdapterDescriptor[]> {
  return request("/api/agents/adapters")
}

export async function listSessions(taskRoomId: string): Promise<RuntimeSessionDto[]> {
  return request(`/api/task-rooms/${taskRoomId}/sessions`)
}

export async function startAgentSession(
  taskRoomId: string,
  input: StartAgentSessionRequest
): Promise<RuntimeActionResponse> {
  return request(`/api/task-rooms/${taskRoomId}/agents/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input)
  })
}

export async function sendSessionInput(
  taskRoomId: string,
  sessionId: string,
  content: string
): Promise<RuntimeActionResponse> {
  return request(`/api/task-rooms/${taskRoomId}/sessions/${sessionId}/input`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ content })
  })
}

export async function stopSession(taskRoomId: string, sessionId: string): Promise<RuntimeActionResponse> {
  return request(`/api/task-rooms/${taskRoomId}/sessions/${sessionId}/stop`, { method: "POST" })
}

export async function listWorktrees(taskRoomId: string): Promise<WorktreeInfoDto[]> {
  return request(`/api/task-rooms/${taskRoomId}/worktrees`)
}

export async function createWorktree(
  taskRoomId: string,
  agentId: string,
  baseRef?: string
): Promise<{ agentId: string; path: string }> {
  return request(`/api/task-rooms/${taskRoomId}/worktrees`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ agentId, baseRef })
  })
}

export async function scanWorktreeDiff(taskRoomId: string, agentId: string): Promise<WorktreeDiffResponse> {
  return request(`/api/task-rooms/${taskRoomId}/worktrees/${agentId}/diff`, { method: "POST" })
}

export async function getWorktreePatch(taskRoomId: string, agentId: string): Promise<WorktreePatchResponse> {
  return request(`/api/task-rooms/${taskRoomId}/worktrees/${agentId}/diff`)
}

export async function requestWorktreeMerge(taskRoomId: string, agentId: string): Promise<{ status: string; approval?: Approval }> {
  return request(`/api/task-rooms/${taskRoomId}/worktrees/${agentId}/merge`, { method: "POST" })
}

export async function discardWorktree(taskRoomId: string, agentId: string): Promise<{ ok: boolean }> {
  return request(`/api/task-rooms/${taskRoomId}/worktrees/${agentId}/discard`, { method: "POST" })
}

export async function resolveApproval(
  taskRoomId: string,
  approvalId: string,
  status: ApprovalResolveStatus
): Promise<{ approval: Approval; event: { type: string } }> {
  return request(`/api/task-rooms/${taskRoomId}/approvals/${approvalId}/resolve`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status })
  })
}

export async function requestDecision(
  taskRoomId: string,
  reason?: string
): Promise<{ event: BaseEvent }> {
  return request(`/api/task-rooms/${taskRoomId}/decisions/request`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason })
  })
}

export async function resolveDecision(
  taskRoomId: string,
  eventId: string,
  selectedOptionId: string
): Promise<{ event: BaseEvent }> {
  return request(`/api/task-rooms/${taskRoomId}/decisions/${eventId}/resolve`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ selectedOptionId })
  })
}

export async function exportTaskRoom(
  taskRoomId: string
): Promise<{ exportedAt: string; taskRoom: TaskRoom; events: BaseEvent[] }> {
  return request(`/api/task-rooms/${taskRoomId}/export`)
}

export type { DiffStat }
