import { execFileSync } from "node:child_process"
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { WorktreeManager, parseDiffStat } from "../src/workspace/worktree-manager"

const dirs: string[] = []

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

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("parseDiffStat", () => {
  it("parses git diff --stat output into a summary", () => {
    expect(
      parseDiffStat(" src/app.ts | 10 +++++-----\n 1 file changed, 5 insertions(+), 5 deletions(-)\n")
    ).toEqual({
      filesChanged: 1,
      insertions: 5,
      deletions: 5
    })
  })
})

describe("WorktreeManager", () => {
  it("creates a worktree, scans a diff, writes a patch, and merges it back", () => {
    const workspace = tempDir("maw-wt-")
    git(["init"], workspace)
    git(["config", "user.email", "test@example.com"], workspace)
    git(["config", "user.name", "Test"], workspace)
    writeFileSync(join(workspace, "file.txt"), "one\n", "utf8")
    git(["add", "."], workspace)
    git(["commit", "-m", "initial"], workspace)

    const manager = new WorktreeManager(workspace)
    const worktreePath = manager.create("task_1", "agent_1")

    writeFileSync(join(worktreePath, "file.txt"), "one\ntwo\n", "utf8")

    const diffStat = manager.diffStat(worktreePath)
    expect(diffStat.filesChanged).toBe(1)
    expect(diffStat.insertions).toBe(1)

    const patchPath = manager.writePatch("task_1", "agent_1", worktreePath)
    expect(existsSync(patchPath)).toBe(true)

    manager.merge(worktreePath, patchPath)
    expect(normalizeLineEndings(readFileSync(join(workspace, "file.txt"), "utf8"))).toBe("one\ntwo\n")
  })

  it("tracks the base commit so committed worktree changes are included in diff and merge", () => {
    const workspace = tempDir("maw-wt-commit-")
    git(["init"], workspace)
    git(["config", "user.email", "test@example.com"], workspace)
    git(["config", "user.name", "Test"], workspace)
    writeFileSync(join(workspace, "file.txt"), "one\n", "utf8")
    git(["add", "."], workspace)
    git(["commit", "-m", "initial"], workspace)

    const manager = new WorktreeManager(workspace)
    const worktreePath = manager.create("task_1", "agent_1")

    writeFileSync(join(worktreePath, "file.txt"), "one\ncommitted\n", "utf8")
    git(["add", "."], worktreePath)
    git(["commit", "-m", "worktree change"], worktreePath)

    const diffStat = manager.diffStat(worktreePath)
    expect(diffStat.filesChanged).toBe(1)
    expect(diffStat.insertions).toBe(1)

    const patchPath = manager.writePatch("task_1", "agent_1", worktreePath)
    manager.merge(worktreePath, patchPath)
    expect(normalizeLineEndings(readFileSync(join(workspace, "file.txt"), "utf8"))).toBe("one\ncommitted\n")
  })

  it("lists created worktrees by task room", () => {
    const workspace = tempDir("maw-wt-list-")
    git(["init"], workspace)
    git(["config", "user.email", "test@example.com"], workspace)
    git(["config", "user.name", "Test"], workspace)
    writeFileSync(join(workspace, "file.txt"), "one\n", "utf8")
    git(["add", "."], workspace)
    git(["commit", "-m", "initial"], workspace)

    const manager = new WorktreeManager(workspace)
    manager.create("task_1", "agent_1")
    manager.create("task_1", "agent_2")

    const worktrees = manager.list("task_1")
    expect(worktrees.map(worktree => worktree.agentId).sort()).toEqual(["agent_1", "agent_2"])
  })
})
