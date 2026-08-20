import { describe, expect, it } from "vitest"
import { AgentRegistry } from "../src/registry/agent-registry"

describe("AgentRegistry", () => {
  it("lists runnable and planned adapters with capabilities", () => {
    const adapters = new AgentRegistry({ commandResolver: () => undefined }).list()

    expect(adapters.map(adapter => adapter.id)).toEqual([
      "generic-pty",
      "cli-once",
      "codex-cli",
      "claude-cli",
      "glm-cli",
      "harness-agent",
      "cursor-agent"
    ])
    expect(adapters.find(adapter => adapter.id === "generic-pty")).toMatchObject({
      kind: "pty-cli",
      maturity: "mvp",
      availability: "configured",
      capabilities: {
        supportsInteractiveSession: true,
        supportsStructuredOutput: true,
        supportsProjectWorkspace: true
      }
    })
    expect(adapters.find(adapter => adapter.id === "cli-once")).toMatchObject({
      kind: "cli-once",
      maturity: "experimental",
      availability: "configured",
      capabilities: {
        supportsInteractiveSession: false,
        supportsProjectWorkspace: true
      }
    })
    expect(adapters.find(adapter => adapter.id === "codex-cli")).toMatchObject({
      displayName: "Codex CLI",
      maturity: "mvp",
      availability: "unsupported",
      capabilities: {
        supportsFileEditing: true,
        supportsProjectWorkspace: true
      }
    })
    expect(adapters.find(adapter => adapter.id === "claude-cli")).toMatchObject({
      displayName: "Claude Code",
      availability: "unsupported"
    })
    expect(adapters.find(adapter => adapter.id === "glm-cli")).toMatchObject({
      displayName: "GLM CLI",
      kind: "pty-cli",
      maturity: "experimental",
      availability: "unsupported"
    })
    expect(adapters.find(adapter => adapter.id === "harness-agent")).toMatchObject({
      kind: "cloud-api",
      maturity: "experimental",
      availability: "unsupported"
    })
    expect(adapters.find(adapter => adapter.id === "cursor-agent")).toMatchObject({
      kind: "editor-bridge",
      maturity: "experimental",
      availability: "unsupported"
    })
  })

  it("returns runnable adapters by id", () => {
    const registry = new AgentRegistry()

    expect(registry.get("codex-cli").displayName).toBe("Codex CLI")
    expect(() => registry.get("missing-agent")).toThrow("Agent adapter not found: missing-agent")
  })

  it("reports installed CLI adapters with their discovered default commands", () => {
    const registry = new AgentRegistry({
      commandResolver: candidates => {
        const candidate = candidates[0]
        if (candidate === "codex.exe") return { command: "C:\\Tools\\codex.exe", args: [] }
        if (candidate === "claude.exe") return { command: "C:\\Tools\\claude.exe", args: [] }
        if (candidate === "glm.exe") return { command: "C:\\Tools\\glm.exe", args: [] }
        return undefined
      }
    })

    const adapters = registry.list()

    expect(adapters.find(adapter => adapter.id === "codex-cli")).toMatchObject({
      availability: "installed",
      defaultCommand: { command: "C:\\Tools\\codex.exe", args: [] }
    })
    expect(adapters.find(adapter => adapter.id === "claude-cli")).toMatchObject({
      availability: "installed",
      defaultCommand: { command: "C:\\Tools\\claude.exe", args: [] }
    })
    expect(adapters.find(adapter => adapter.id === "glm-cli")).toMatchObject({
      availability: "installed",
      defaultCommand: { command: "C:\\Tools\\glm.exe", args: [] }
    })
  })
})
