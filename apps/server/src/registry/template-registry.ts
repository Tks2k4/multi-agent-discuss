import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import YAML from "yaml"

export type TaskTemplate = {
  id: string
  name: string
  description?: string
  default_workspace_strategy?: "shared-context" | "per-agent-worktree" | "hybrid"
  roles: Array<{ role_id: string; required: boolean }>
  phases: string[]
}

export class TemplateRegistry {
  constructor(private readonly workspaceRoot: string) {}

  list(): TaskTemplate[] {
    const dir = join(this.workspaceRoot, ".multi-agent", "templates")
    if (!existsSync(dir)) return []

    return readdirSync(dir)
      .filter(file => file.endsWith(".yaml"))
      .map(file => YAML.parse(readFileSync(join(dir, file), "utf8")) as TaskTemplate)
      .sort((a, b) => a.name.localeCompare(b.name))
  }
}
