import type { AgentAdapterDescriptor } from "@maw/shared/agents"
import type { ApprovalPromptDetect } from "@maw/shared/approvals"
import type { BaseEvent } from "@maw/shared/events"

export type AgentInput = {
  content: string
}

export type ParsedAgentOutput = {
  events: BaseEvent[]
}

export type AgentAdapter = AgentAdapterDescriptor & {
  buildInitialPrompt(context: { rolePrompt: string; taskGoal: string }): string
  formatUserInput(input: AgentInput): string
  parseOutput(context: {
    taskRoomId: string
    agentId: string
    chunk: string
    timestamp: string
  }): ParsedAgentOutput
  detectApprovalPrompt?(context: { chunk: string }): ApprovalPromptDetect | undefined
}