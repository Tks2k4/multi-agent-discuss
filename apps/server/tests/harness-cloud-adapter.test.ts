import { describe, expect, it } from "vitest"
import { HarnessCloudAdapter } from "../src/sessions/adapters/harness-cloud-adapter"

describe("HarnessCloudAdapter", () => {
  it("declares a cloud-api adapter descriptor", () => {
    const adapter = new HarnessCloudAdapter()

    expect(adapter.id).toBe("harness-agent")
    expect(adapter.displayName).toBe("Harness Cloud Agent")
    expect(adapter.kind).toBe("cloud-api")
    expect(adapter.maturity).toBe("experimental")
    expect(adapter.capabilities.supportsInteractiveSession).toBe(true)
    expect(adapter.capabilities.supportsProjectWorkspace).toBe(false)
    expect(adapter.defaultCommand).toBeDefined()
  })

  it("frames user input so the bridge receives one complete prompt", () => {
    const adapter = new HarnessCloudAdapter()
    const framed = adapter.formatUserInput({ content: "line one\nline two" })

    expect(framed).toContain('"line one\\nline two"')
    expect(framed).toContain("__HARNESS_END__")
  })

  it("parses structured agent-message output", () => {
    const adapter = new HarnessCloudAdapter()
    const parsed = adapter.parseOutput({
      taskRoomId: "task_1",
      agentId: "agent_harness",
      chunk: '<agent-message intent="status">Ready from cloud</agent-message>',
      timestamp: "2026-08-20T00:00:00.000Z"
    })

    expect(parsed.events.some(event => event.type === "message.agent")).toBe(true)
    const message = parsed.events.find(event => event.type === "message.agent")
    expect(message?.payload).toMatchObject({
      intent: "status",
      content: "Ready from cloud",
      structured: true
    })
  })
})
