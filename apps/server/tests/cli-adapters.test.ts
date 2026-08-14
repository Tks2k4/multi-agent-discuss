import { describe, expect, it } from "vitest"
import { AgentRegistry } from "../src/registry/agent-registry"
import { ClaudeCliAdapter } from "../src/sessions/adapters/claude-cli-adapter"
import { CodexCliAdapter } from "../src/sessions/adapters/codex-cli-adapter"
import type { AgentAdapter } from "../src/sessions/adapters/agent-adapter"

const promptContext = {
  rolePrompt: "You are the reviewer. Challenge weak assumptions.",
  taskGoal: "Review the adapter runtime design."
}

function expectStructuredMessage(adapter: AgentAdapter) {
  const parsed = adapter.parseOutput({
    taskRoomId: "room_1",
    agentId: "agent_1",
    chunk: 'noise <agent-message intent="proposal">Ship the registry first.</agent-message>',
    timestamp: "2026-06-20T00:00:00.000Z"
  })

  expect(parsed.events.map(event => event.type)).toEqual(["pty.output", "message.agent"])
  expect(parsed.events[1]?.payload).toMatchObject({
    intent: "proposal",
    content: "Ship the registry first.",
    structured: true
  })
}

describe("CodexCliAdapter", () => {
  it("builds a Codex-specific launch prompt and PTY input", () => {
    const adapter = new CodexCliAdapter()

    const prompt = adapter.buildInitialPrompt(promptContext)

    expect(adapter).toMatchObject({
      id: "codex-cli",
      displayName: "Codex CLI",
      maturity: "mvp",
      capabilities: {
        supportsInteractiveSession: true,
        supportsFileEditing: true,
        supportsApprovalInterception: true
      }
    })
    expect(prompt).toContain("You are Codex CLI")
    expect(prompt).toContain(promptContext.rolePrompt)
    expect(prompt).toContain(`Task goal: ${promptContext.taskGoal}`)
    expect(prompt).toContain('<agent-message intent="status">')
    expect(prompt).toContain("intent values: status, question, proposal, result, blocker")
    expect(adapter.formatUserInput({ content: "Continue" })).toBe("Continue\r")
  })

  it("extracts structured room messages from PTY output", () => {
    expectStructuredMessage(new CodexCliAdapter())
  })
})

describe("ClaudeCliAdapter", () => {
  it("builds a Claude-specific launch prompt and PTY input", () => {
    const adapter = new ClaudeCliAdapter()

    const prompt = adapter.buildInitialPrompt(promptContext)

    expect(adapter).toMatchObject({
      id: "claude-cli",
      displayName: "Claude Code",
      maturity: "mvp",
      capabilities: {
        supportsInteractiveSession: true,
        supportsFileEditing: true,
        supportsApprovalInterception: true
      }
    })
    expect(prompt).toContain("You are Claude Code")
    expect(prompt).toContain(promptContext.rolePrompt)
    expect(prompt).toContain(`Task goal: ${promptContext.taskGoal}`)
    expect(prompt).toContain('<agent-message intent="status">')
    expect(prompt).toContain("intent values: status, question, proposal, result, blocker")
    expect(adapter.formatUserInput({ content: "Continue" })).toBe("Continue\r")
  })

  it("extracts structured room messages from PTY output", () => {
    expectStructuredMessage(new ClaudeCliAdapter())
  })
})

describe("AgentRegistry CLI adapters", () => {
  it("exposes Claude Code as a runnable adapter", () => {
    const registry = new AgentRegistry({ commandResolver: () => undefined })

    expect(registry.get("claude-cli")).toBeInstanceOf(ClaudeCliAdapter)
    expect(registry.list().find(adapter => adapter.id === "claude-cli")).toMatchObject({
      maturity: "mvp",
      availability: "unsupported"
    })
  })
})
