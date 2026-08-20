import { createId } from "@maw/shared/ids"
import type { AgentAdapter, AgentInput, ParsedAgentOutput } from "./agent-adapter.js"
import { buildCliLaunchPrompt } from "./cli-prompt.js"

const messagePattern = /<agent-message\s+intent="([^"]+)">([\s\S]*?)<\/agent-message>/g

export class CliOnceAdapter implements AgentAdapter {
  id = "cli-once"
  displayName = "One-shot CLI Agent"
  kind = "cli-once" as const
  maturity = "experimental" as const
  availability = "configured" as const
  capabilities = {
    supportsInteractiveSession: false,
    supportsResume: false,
    supportsStructuredOutput: true,
    supportsFileEditing: false,
    supportsProjectWorkspace: true,
    supportsApprovalInterception: false
  }

  buildInitialPrompt(context: { rolePrompt: string; taskGoal: string }): string {
    return [
      buildCliLaunchPrompt("One-shot CLI Agent", context),
      "",
      "Run once, produce your answer, then exit. Do not wait for follow-up input.",
      ""
    ].join("\n")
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
