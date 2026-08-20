import { describe, expect, it } from "vitest"
import { CursorEditorBridgeAdapter } from "../src/sessions/adapters/cursor-editor-bridge-adapter"

describe("CursorEditorBridgeAdapter", () => {
  it("declares an editor bridge adapter descriptor", () => {
    const adapter = new CursorEditorBridgeAdapter()

    expect(adapter.id).toBe("cursor-agent")
    expect(adapter.displayName).toBe("Cursor-style Editor Agent")
    expect(adapter.kind).toBe("editor-bridge")
    expect(adapter.maturity).toBe("experimental")
    expect(adapter.capabilities.supportsFileEditing).toBe(true)
    expect(adapter.capabilities.supportsProjectWorkspace).toBe(true)
    expect(adapter.defaultCommand).toBeDefined()
  })

  it("frames user input for the editor bridge", () => {
    const adapter = new CursorEditorBridgeAdapter()
    const framed = adapter.formatUserInput({ content: "edit file\nsave" })

    expect(framed).toContain('"edit file\\nsave"')
    expect(framed).toContain("__EDITOR_BRIDGE_END__")
  })

  it("parses structured agent-message output", () => {
    const adapter = new CursorEditorBridgeAdapter()
    const parsed = adapter.parseOutput({
      taskRoomId: "task_1",
      agentId: "agent_cursor",
      chunk: '<agent-message intent="proposal">Refactor the adapter</agent-message>',
      timestamp: "2026-08-20T00:00:00.000Z"
    })

    const message = parsed.events.find(event => event.type === "message.agent")
    expect(message?.payload).toMatchObject({
      intent: "proposal",
      content: "Refactor the adapter",
      structured: true
    })
  })
})
