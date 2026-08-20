import { createId } from "@maw/shared/ids"
import { fileURLToPath } from "node:url"
import type { AgentAdapter, AgentInput, ParsedAgentOutput } from "./agent-adapter.js"
import { buildCliLaunchPrompt } from "./cli-prompt.js"

const bridgePath = fileURLToPath(new URL("./editor-bridge.mjs", import.meta.url))
const messagePattern = /<agent-message\s+intent="([^"]+)">([\s\S]*?)<\/agent-message>/g

export function isEditorBridgeConfigured(): boolean {
  return Boolean(process.env.EDITOR_BRIDGE_URL)
}

export class CursorEditorBridgeAdapter implements AgentAdapter {
  id = "cursor-agent"
  displayName = "Cursor-style Editor Agent"
  kind = "editor-bridge" as const
  maturity = "experimental" as const
  availability = isEditorBridgeConfigured() ? ("configured" as const) : ("unsupported" as const)
  capabilities = {
    supportsInteractiveSession: true,
    supportsResume: false,
    supportsStructuredOutput: true,
    supportsFileEditing: true,
    supportsProjectWorkspace: true,
    supportsApprovalInterception: false
  }
  defaultCommand = {
    command: process.execPath,
    args: [bridgePath]
  }

  buildInitialPrompt(context: { rolePrompt: string; taskGoal: string }): string {
    return buildCliLaunchPrompt("Cursor-style Editor Agent", context)
  }

  formatUserInput(input: AgentInput): string {
    return `${JSON.stringify({ content: input.content })}\n__EDITOR_BRIDGE_END__\n`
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
