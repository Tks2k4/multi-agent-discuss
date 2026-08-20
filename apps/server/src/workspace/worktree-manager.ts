import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs"
import { basename, dirname, join } from "node:path"
import { git } from "./git.js"

export type DiffStat = {
  filesChanged: number
  insertions: number
  deletions: number
}

export type WorktreeInfo = {
  taskRoomId: string
  agentId: string
  path: string
}

export class WorktreeManager {
  constructor(private readonly workspaceRoot: string) {}

  create(taskRoomId: string, agentId: string, baseRef = "HEAD"): string {
    const path = this.pathFor(taskRoomId, agentId)
    mkdirSync(join(path, ".."), { recursive: true })
    git(["worktree", "add", path, baseRef], this.workspaceRoot)
    const baseSha = git(["rev-parse", "HEAD"], path).trim()
    writeFileSync(this.basePathFor(path), baseSha, "utf8")
    return path
  }

  list(taskRoomId?: string): WorktreeInfo[] {
    const root = join(this.workspaceRoot, ".multi-agent", "worktrees")
    if (!existsSync(root)) return []
    const taskIds = taskRoomId ? [taskRoomId] : readdirSync(root)
    const worktrees: WorktreeInfo[] = []
    for (const taskId of taskIds) {
      const taskDir = join(root, taskId)
      if (!existsSync(taskDir)) continue
      for (const agentId of readdirSync(taskDir)) {
        const path = join(taskDir, agentId)
        if (!existsSync(path) || !statSync(path).isDirectory()) continue
        worktrees.push({ taskRoomId: taskId, agentId, path })
      }
    }
    return worktrees
  }

  baseRef(path: string): string {
    return this.readBase(path) ?? "HEAD"
  }

  diffStat(path: string): DiffStat {
    this.includeUntracked(path)
    return parseDiffStat(git(["diff", this.baseOrHead(path), "--stat"], path))
  }

  diff(path: string): string {
    this.includeUntracked(path)
    return git(["diff", this.baseOrHead(path)], path)
  }

  writePatch(taskRoomId: string, agentId: string, path: string): string {
    const patchDir = join(this.workspaceRoot, ".multi-agent", "tasks", taskRoomId, "patches")
    mkdirSync(patchDir, { recursive: true })
    const patchPath = join(patchDir, `${agentId}.patch`)
    writeFileSync(patchPath, this.diff(path), "utf8")
    return patchPath
  }

  merge(path: string, patchPath: string): void {
    git(["apply", "--whitespace=nowarn", patchPath], this.workspaceRoot)
  }

  discard(path: string): void {
    git(["reset", "--hard", this.baseOrHead(path)], path)
    git(["clean", "-fd"], path)
  }

  remove(path: string): void {
    git(["worktree", "remove", "--force", path], this.workspaceRoot)
  }

  private includeUntracked(path: string): void {
    git(["add", "-N", "."], path)
  }

  private baseOrHead(path: string): string {
    return this.readBase(path) ?? "HEAD"
  }

  private basePathFor(path: string): string {
    return join(dirname(path), `${basename(path)}.base`)
  }

  private readBase(path: string): string | undefined {
    const basePath = this.basePathFor(path)
    if (!existsSync(basePath)) return undefined
    return readFileSync(basePath, "utf8").trim() || undefined
  }

  private pathFor(taskRoomId: string, agentId: string): string {
    return join(this.workspaceRoot, ".multi-agent", "worktrees", taskRoomId, agentId)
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
