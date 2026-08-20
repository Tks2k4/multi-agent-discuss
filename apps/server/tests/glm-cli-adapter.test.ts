import { describe, expect, it } from "vitest"
import { GlmCliAdapter } from "../src/sessions/adapters/glm-cli-adapter"

describe("GlmCliAdapter", () => {
  it("declares a PTY CLI adapter descriptor", () => {
    const adapter = new GlmCliAdapter()

    expect(adapter.id).toBe("glm-cli")
    expect(adapter.displayName).toBe("GLM CLI")
    expect(adapter.kind).toBe("pty-cli")
    expect(adapter.maturity).toBe("experimental")
    expect(adapter.capabilities.supportsInteractiveSession).toBe(true)
    expect(adapter.capabilities.supportsProjectWorkspace).toBe(true)
  })

  it("builds a launch prompt with role and goal", () => {
    const adapter = new GlmCliAdapter()
    const prompt = adapter.buildInitialPrompt({
      rolePrompt: "You are a reviewer.",
      taskGoal: "Review the design."
    })

    expect(prompt).toContain("GLM CLI")
    expect(prompt).toContain("You are a reviewer.")
    expect(prompt).toContain("Review the design.")
  })

  it("parses structured agent-message output", () => {
    const adapter = new GlmCliAdapter()
    const parsed = adapter.parseOutput({
      taskRoomId: "task_1",
      agentId: "agent_glm",
      chunk: '<agent-message intent="proposal">Use an adapter registry</agent-message>',
      timestamp: "2026-08-20T00:00:00.000Z"
    })

    const message = parsed.events.find(event => event.type === "message.agent")
    expect(message?.payload).toMatchObject({
      intent: "proposal",
      content: "Use an adapter registry",
      structured: true
    })
  })
})
