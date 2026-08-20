import { createId } from "@maw/shared/ids"
import type { AgentAdapter, AgentInput, ParsedAgentOutput } from "./agent-adapter.js"
import { buildCliLaunchPrompt } from "./cli-prompt.js"

const messagePattern = /<agent-message\s+intent="([^"]+)">([\s\S]*?)<\/agent-message>/g

export class GlmCliAdapter implements AgentAdapter {
  id = "glm-cli"
  displayName = "GLM CLI"
  kind = "pty-cli" as const
  maturity = "experimental" as const
  availability = "unsupported" as const
  capabilities = {
    supportsInteractiveSession: true,
    supportsResume: false,
    supportsStructuredOutput: true,
    supportsFileEditing: true,
    supportsProjectWorkspace: true,
    supportsApprovalInterception: false
  }

  buildInitialPrompt(context: { rolePrompt: string; taskGoal: string }): string {
    return buildCliLaunchPrompt("GLM CLI", context)
  }

  formatUserInput(input: AgentInput): string {
    return `${input.content}\r`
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
