import type { AgentAdapterDescriptor } from "@maw/shared/agents"
import type { AgentAdapter } from "../sessions/adapters/agent-adapter.js"
import { ClaudeCliAdapter } from "../sessions/adapters/claude-cli-adapter.js"
import { CodexCliAdapter } from "../sessions/adapters/codex-cli-adapter.js"
import { GenericPtyAdapter } from "../sessions/adapters/generic-pty-adapter.js"
import { HarnessCloudAdapter, isHarnessConfigured } from "../sessions/adapters/harness-cloud-adapter.js"
import { nodeCommandResolver, type CommandResolver } from "./command-resolver.js"

const plannedAdapters: AgentAdapterDescriptor[] = [
  {
    id: "glm-cli",
    displayName: "GLM CLI",
    kind: "pty-cli",
    maturity: "planned",
    availability: "planned",
    capabilities: {
      supportsInteractiveSession: false,
      supportsResume: false,
      supportsStructuredOutput: true,
      supportsFileEditing: false,
      supportsProjectWorkspace: true,
      supportsApprovalInterception: false
    }
  },
  {
    id: "cursor-agent",
    displayName: "Cursor-style Agent",
    kind: "editor-bridge",
    maturity: "planned",
    availability: "planned",
    capabilities: {
      supportsInteractiveSession: false,
      supportsResume: false,
      supportsStructuredOutput: false,
      supportsFileEditing: true,
      supportsProjectWorkspace: true,
      supportsApprovalInterception: false
    }
  }
]

export type AgentRegistryOptions = {
  commandResolver?: CommandResolver
}

export class AgentRegistry {
  private readonly adapters = new Map<string, AgentAdapter>()
  private readonly commandResolver: CommandResolver

  constructor(options: AgentRegistryOptions = {}) {
    this.commandResolver = options.commandResolver ?? nodeCommandResolver
    this.register(new GenericPtyAdapter())
    this.register(new CodexCliAdapter())
    this.register(new ClaudeCliAdapter())
    this.register(new HarnessCloudAdapter())
  }

  register(adapter: AgentAdapter): void {
    this.adapters.set(adapter.id, adapter)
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
      if (adapter.id === "harness-agent") {
        const configured = isHarnessConfigured()
        return {
          ...adapter,
          availability: configured ? ("configured" as const) : ("unsupported" as const),
          defaultCommand: configured ? adapter.defaultCommand : undefined
        }
      }
      return adapter
    })
    return [...runnableAdapters, ...plannedAdapters]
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