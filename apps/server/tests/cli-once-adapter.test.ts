import { describe, expect, it } from "vitest"
import { CliOnceAdapter } from "../src/sessions/adapters/cli-once-adapter"

describe("CliOnceAdapter", () => {
  it("declares a one-shot CLI adapter descriptor", () => {
    const adapter = new CliOnceAdapter()

    expect(adapter.id).toBe("cli-once")
    expect(adapter.displayName).toBe("One-shot CLI Agent")
    expect(adapter.kind).toBe("cli-once")
    expect(adapter.maturity).toBe("experimental")
    expect(adapter.availability).toBe("configured")
    expect(adapter.capabilities.supportsInteractiveSession).toBe(false)
    expect(adapter.capabilities.supportsProjectWorkspace).toBe(true)
  })

  it("builds a launch prompt that asks the command to run once and exit", () => {
    const adapter = new CliOnceAdapter()
    const prompt = adapter.buildInitialPrompt({
      rolePrompt: "You are a researcher.",
      taskGoal: "Summarize findings."
    })

    expect(prompt).toContain("Run once")
    expect(prompt).toContain("Summarize findings.")
  })

  it("parses structured agent-message output", () => {
    const adapter = new CliOnceAdapter()
    const parsed = adapter.parseOutput({
      taskRoomId: "task_1",
      agentId: "agent_once",
      chunk: '<agent-message intent="summary">Done</agent-message>',
      timestamp: "2026-08-20T00:00:00.000Z"
    })

    const message = parsed.events.find(event => event.type === "message.agent")
    expect(message?.payload).toMatchObject({
      intent: "summary",
      content: "Done",
      structured: true
    })
  })
})
