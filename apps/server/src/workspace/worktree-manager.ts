import { join } from "node:path"
import { git } from "./git.js"

export type DiffStat = {
  filesChanged: number
  insertions: number
  deletions: number
}

export class WorktreeManager {
  constructor(private readonly workspaceRoot: string) {}

  create(taskRoomId: string, agentId: string): string {
    const path = join(this.workspaceRoot, ".multi-agent", "worktrees", taskRoomId, agentId)
    git(["worktree", "add", path, "HEAD"], this.workspaceRoot)
    return path
  }

  diffStat(path: string): DiffStat {
    return parseDiffStat(git(["diff", "--stat"], path))
  }
}

export function parseDiffStat(output: string): DiffStat {
  const summary = output.split("\n").find(line => line.includes("file changed"))
  if (!summary) return { filesChanged: 0, insertions: 0, deletions: 0 }
  return {
    filesChanged: numberBefore(summary, "file changed"),
    insertions: numberBefore(summary, "insertion"),
    deletions: numberBefore(summary, "deletion")
  }
}

function numberBefore(text: string, token: string): number {
  const match = text.match(new RegExp(`(\\d+) ${token}`))
  return match ? Number(match[1]) : 0
}
