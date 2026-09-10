import type { AgentAdapterDescriptor } from "@maw/shared/agents"
import type { AgentAdapter } from "../sessions/adapters/agent-adapter.js"
import { CliOnceAdapter } from "../sessions/adapters/cli-once-adapter.js"
import { ClaudeCliAdapter } from "../sessions/adapters/claude-cli-adapter.js"
import { CodexCliAdapter } from "../sessions/adapters/codex-cli-adapter.js"
import { CursorEditorBridgeAdapter, isEditorBridgeConfigured } from "../sessions/adapters/cursor-editor-bridge-adapter.js"
import { GenericPtyAdapter } from "../sessions/adapters/generic-pty-adapter.js"
import { GlmCliAdapter } from "../sessions/adapters/glm-cli-adapter.js"
import { HarnessCloudAdapter, isHarnessConfigured } from "../sessions/adapters/harness-cloud-adapter.js"
import { nodeCommandResolver, type CommandResolver } from "./command-resolver.js"

export type AgentRegistryOptions = {
  commandResolver?: CommandResolver
}

export class AgentRegistry {
  private readonly adapters = new Map<string, AgentAdapter>()
  private readonly commandResolver: CommandResolver

  constructor(options: AgentRegistryOptions = {}) {
    this.commandResolver = options.commandResolver ?? nodeCommandResolver
    this.register(new GenericPtyAdapter())
    this.register(new CliOnceAdapter())
    this.register(new CodexCliAdapter())
    this.register(new ClaudeCliAdapter())
    this.register(new GlmCliAdapter())
    this.register(new HarnessCloudAdapter())
    this.register(new CursorEditorBridgeAdapter())
  }

  register(adapter: AgentAdapter): void {
    this.adapters.set(adapter.id, adapter)
  }

  /** Registry lookup without CLI discovery probing (cheap, side-effect free). */
  has(id: string): boolean {
    return this.adapters.has(id)
  }

  get(id: string): AgentAdapter {
    const adapter = this.adapters.get(id)
    if (!adapter) throw new Error(`Agent adapter not found: ${id}`)
    return adapter
  }

  list(): AgentAdapterDescriptor[] {
    const runnableAdapters = [...this.adapters.values()].map(adapter => {
      if (adapter.id === "codex-cli") return this.withCliDiscovery(adapter, ["codex.exe", "codex"])
      if (adapter.id === "claude-cli") return this.withCliDiscovery(adapter, ["claude.exe", "claude"])
      if (adapter.id === "glm-cli") return this.withCliDiscovery(adapter, ["glm.exe", "glm"])
      if (adapter.id === "harness-agent") {
        const configured = isHarnessConfigured()
        return {
          ...adapter,
          availability: configured ? ("configured" as const) : ("unsupported" as const),
          defaultCommand: configured ? adapter.defaultCommand : undefined
        }
      }
      if (adapter.id === "cursor-agent") {
        const configured = isEditorBridgeConfigured()
        return {
          ...adapter,
          availability: configured ? ("configured" as const) : ("unsupported" as const),
          defaultCommand: configured ? adapter.defaultCommand : undefined
        }
      }
      return adapter
    })
    return runnableAdapters
  }

  private withCliDiscovery(descriptor: AgentAdapterDescriptor, candidates: string[]): AgentAdapterDescriptor {
    const defaultCommand = this.commandResolver(candidates)
    return {
      ...descriptor,
      availability: defaultCommand ? "installed" : "unsupported",
      defaultCommand
    }
  }
}