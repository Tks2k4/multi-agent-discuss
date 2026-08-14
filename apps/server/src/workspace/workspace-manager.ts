import { mkdirSync } from "node:fs"
import { join } from "node:path"

export class WorkspaceManager {
  constructor(private readonly workspaceRoot: string) {}

  taskDir(taskRoomId: string): string {
    const dir = join(this.workspaceRoot, ".multi-agent", "tasks", taskRoomId)
    mkdirSync(dir, { recursive: true })
    return dir
  }

  worktreeDir(taskRoomId: string, agentId: string): string {
    const dir = join(this.workspaceRoot, ".multi-agent", "worktrees", taskRoomId, agentId)
    mkdirSync(dir, { recursive: true })
    return dir
  }
}
