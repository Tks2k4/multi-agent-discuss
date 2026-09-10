import { execFileSync } from "node:child_process"
import { mkdtempSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { buildApp } from "../src/app"

const dirs: string[] = []
const apps: Array<{ close(): Promise<void> }> = []

function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  dirs.push(dir)
  return dir
}

function git(args: string[], cwd: string): string {
  return execFileSync("git", args, { cwd, encoding: "utf8" })
}

function normalizeLineEndings(value: string): string {
  return value.replace(/\r\n/g, "\n")
}

afterEach(async () => {
  for (const app of apps.splice(0)) await app.close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("worktree routes", () => {
  it("creates a worktree, scans a diff, and merges back after approval", async () => {
    const workspace = tempDir("maw-wt-routes-")
    git(["init"], workspace)
    git(["config", "user.email", "test@example.com"], workspace)
    git(["config", "user.name", "Test"], workspace)
    writeFileSync(join(workspace, "file.txt"), "one\n", "utf8")
    git(["add", "."], workspace)
    git(["commit", "-m", "initial"], workspace)

    const app = await buildApp({
      dbPath: join(workspace, ".multi-agent", "data", "app.db"),
      logger: false,
      workspaceRoot: workspace
    })
    apps.push(app)

    const created = await app.inject({
      method: "POST",
      url: "/api/task-rooms",
      payload: {
        title: "Worktree flow",
        goal: "Exercise worktree merge",
        templateId: "code-implementation",
        workspacePath: workspace
      }
    })
    const room = created.json()

    const wtCreated = await app.inject({
      method: "POST",
      url: `/api/task-rooms/${room.id}/worktrees`,
      payload: { agentId: "agent_1" }
    })
    expect(wtCreated.statusCode).toBe(200)
    const worktreePath = wtCreated.json().path as string
    writeFileSync(join(worktreePath, "file.txt"), "one\ntwo\n", "utf8")

    const diffScanned = await app.inject({
      method: "POST",
      url: `/api/task-rooms/${room.id}/worktrees/agent_1/diff`
    })
    expect(diffScanned.statusCode).toBe(200)
    expect(diffScanned.json().diffStat).toMatchObject({ filesChanged: 1, insertions: 1, deletions: 0 })

    const mergeRequested = await app.inject({
      method: "POST",
      url: `/api/task-rooms/${room.id}/worktrees/agent_1/merge`
    })
    expect(mergeRequested.statusCode).toBe(200)
    expect(mergeRequested.json().status).toBe("approval_required")
    const approvalId = mergeRequested.json().approval.id as string

    const resolved = await app.inject({
      method: "POST",
      url: `/api/task-rooms/${room.id}/approvals/${approvalId}/resolve`,
      payload: { status: "approved" }
    })
    expect(resolved.statusCode).toBe(200)

    expect(normalizeLineEndings(readFileSync(join(workspace, "file.txt"), "utf8"))).toBe("one\ntwo\n")

    // The merge flow cleans the worktree up once the patch is applied.
    expect(existsSync(worktreePath)).toBe(false)
    expect(resolved.json().approval.status).toBe("approved")

    const state = await app.inject({ method: "GET", url: `/api/task-rooms/${room.id}/state` })
    expect(state.statusCode).toBe(200)
    const body = state.json()
    expect(body.worktrees[0]).toMatchObject({ agentId: "agent_1", merged: true })
    expect(body.events.some((event: { type: string }) => event.type === "worktree.merged")).toBe(true)
    expect(body.events.some((event: { type: string }) => event.type === "error.raised")).toBe(false)
  })
})
