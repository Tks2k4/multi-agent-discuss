import type { AgentAdapterDescriptor } from "@maw/shared/agents"
import type { CreateTaskRoomRequest, TaskRoomSnapshot, TaskRoomState } from "@maw/shared/api"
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
