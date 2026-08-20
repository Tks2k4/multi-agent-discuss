import type { ApprovalPromptDetect } from "@maw/shared/approvals"
import { createId } from "@maw/shared/ids"
import type { AgentAdapter, AgentInput, ParsedAgentOutput } from "./agent-adapter.js"

const messagePattern = /<agent-message\s+intent="([^"]+)">([\s\S]*?)<\/agent-message>/g
const approvalPromptPattern = /(allow|permit|approve|continue|proceed|confirm)[^?\n]*\?|\[y\/N\]|\[Y\/n\]/i

export class GenericPtyAdapter implements AgentAdapter {
  id = "generic-pty"
  displayName = "Generic PTY Agent"
  kind = "pty-cli" as const
  maturity = "mvp" as const
  availability = "configured" as const
  capabilities = {
    supportsInteractiveSession: true,
    supportsResume: false,
    supportsStructuredOutput: true,
    supportsFileEditing: false,
    supportsProjectWorkspace: true,
    supportsApprovalInterception: false
  }

  buildInitialPrompt(context: { rolePrompt: string; taskGoal: string }): string {
    return [
      context.rolePrompt,
      "",
      `Task goal: ${context.taskGoal}`,
      'When speaking to the group chat, wrap output in <agent-message intent="status">...</agent-message>.',
      ""
    ].join("\n")
  }

  formatUserInput(input: AgentInput): string {
    return `${input.content}\r`
  }

  detectApprovalPrompt(context: { chunk: string }): ApprovalPromptDetect | undefined {
    if (!approvalPromptPattern.test(context.chunk)) return undefined
    return {
      title: "CLI approval prompt detected",
      riskLevel: "high",
      approveInput: "y\r",
      rejectInput: "n\r"
    }
  }

  parseOutput(context: { taskRoomId: string; agentId: string; chunk: string; timestamp: string }): ParsedAgentOutput {
    const events: ParsedAgentOutput["events"] = [
      {
        id: createId("event"),
        taskRoomId: context.taskRoomId,
        type: "pty.output",
        actorType: "agent",
        actorId: context.agentId,
        timestamp: context.timestamp,
        visibility: "debug",
        payload: { chunk: context.chunk }
      }
    ]

    for (const match of context.chunk.matchAll(messagePattern)) {
      events.push({
        id: createId("event"),
        taskRoomId: context.taskRoomId,
        type: "message.agent",
        actorType: "agent",
        actorId: context.agentId,
        timestamp: context.timestamp,
        visibility: "public",
        payload: {
          format: "markdown",
          roleId: "unknown",
          roleName: "Agent",
          intent: match[1] ?? "status",
          content: (match[2] ?? "").trim(),
          structured: true
        }
      })
    }

    return { events }
  }
}