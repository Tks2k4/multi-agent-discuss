export type AgentAdapterKind = "pty-cli" | "cli-once" | "local-api" | "editor-bridge" | "cloud-api"
export type AgentAdapterMaturity = "mvp" | "experimental" | "planned"
export type AgentAdapterAvailability = "installed" | "configured" | "planned" | "unsupported"
export type AgentStatus = "starting" | "ready" | "busy" | "idle" | "waiting_approval" | "failed" | "stopped"

export type AgentAdapterCapabilities = {
  supportsInteractiveSession: boolean
  supportsResume: boolean
  supportsStructuredOutput: boolean
  supportsFileEditing: boolean
  supportsProjectWorkspace: boolean
  supportsApprovalInterception: boolean
}

export type AgentStartCommand = {
  command: string
  args: string[]
}

export type AgentAdapterDescriptor = {
  id: string
  displayName: string
  kind: AgentAdapterKind
  maturity: AgentAdapterMaturity
  availability: AgentAdapterAvailability
  capabilities: AgentAdapterCapabilities
  defaultCommand?: AgentStartCommand
}

export type AgentInstance = {
  id: string
  taskRoomId: string
  adapterId: string
  roleId: string
  displayName: string
  status: AgentStatus
  worktreePath?: string
  ptySessionId?: string
  createdAt: string
  updatedAt: string
}