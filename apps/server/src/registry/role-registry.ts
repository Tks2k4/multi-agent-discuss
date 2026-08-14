import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import YAML from "yaml"

export type RoleCard = {
  id: string
  name: string
  description: string
  default_agent_adapter?: string
  system_prompt?: string
  permissions?: Record<string, boolean>
  speaking?: Record<string, unknown>
}

export class RoleRegistry {
  constructor(private readonly workspaceRoot: string) {}

  list(): RoleCard[] {
    const dir = join(this.workspaceRoot, ".multi-agent", "roles")
    if (!existsSync(dir)) return []

    return readdirSync(dir)
      .filter(file => file.endsWith(".yaml"))
      .map(file => YAML.parse(readFileSync(join(dir, file), "utf8")) as RoleCard)
      .sort((a, b) => a.name.localeCompare(b.name))
  }
}
