import type { AgentStartCommand } from "@maw/shared/agents"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { buildApp } from "../src/app"

const dirs: string[] = []
const apps: Array<{ close(): Promise<void> }> = []

async function testApp(commandResolver: (candidates: string[]) => AgentStartCommand | undefined) {
  const dir = mkdtempSync(join(tmpdir(), "maw-agent-adapters-"))
  dirs.push(dir)
  const app = await buildApp({ dbPath: join(dir, "app.db"), logger: false, workspaceRoot: dir, commandResolver })
  apps.push(app)
  return app
}

afterEach(async () => {
  for (const app of apps.splice(0)) await app.close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("agent adapter routes", () => {
  it("returns adapter descriptors for the task room runtime", async () => {
    const app = await testApp(candidates => {
      const candidate = candidates[0]
      if (candidate === "codex.exe") return { command: "C:\\Tools\\codex.exe", args: [] }
      if (candidate === "claude.exe") return { command: "C:\\Tools\\claude.exe", args: [] }
      return undefined
    })

    const response = await app.inject({ method: "GET", url: "/api/agents/adapters" })

    expect(response.statusCode).toBe(200)
    const adapters = response.json()
    expect(adapters.map((adapter: { id: string }) => adapter.id)).toEqual([
      "generic-pty",
      "cli-once",
      "codex-cli",
      "claude-cli",
      "glm-cli",
      "harness-agent",
      "cursor-agent"
    ])
    expect(adapters.find((adapter: { id: string }) => adapter.id === "codex-cli")).toMatchObject({
      displayName: "Codex CLI",
      availability: "installed",
      defaultCommand: { command: "C:\\Tools\\codex.exe", args: [] },
      capabilities: { supportsFileEditing: true }
    })
    expect(adapters.find((adapter: { id: string }) => adapter.id === "claude-cli")).toMatchObject({
      displayName: "Claude Code",
      availability: "installed",
      defaultCommand: { command: "C:\\Tools\\claude.exe", args: [] }
    })
    expect(adapters.find((adapter: { id: string }) => adapter.id === "glm-cli")).toMatchObject({
      maturity: "experimental",
      availability: "unsupported"
    })
  })
})
