import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { buildApp } from "../src/app"

const dirs: string[] = []
const apps: Array<{ close(): Promise<void> }> = []

function registryWorkspace() {
  const dir = mkdtempSync(join(tmpdir(), "maw-registry-api-"))
  dirs.push(dir)
  mkdirSync(join(dir, ".multi-agent", "roles"), { recursive: true })
  mkdirSync(join(dir, ".multi-agent", "templates"), { recursive: true })
  writeFileSync(
    join(dir, ".multi-agent", "roles", "architect.yaml"),
    "id: architect\nname: Architect\ndescription: Designs boundaries\n"
  )
  writeFileSync(
    join(dir, ".multi-agent", "templates", "architecture-design.yaml"),
    "id: architecture-design\nname: Architecture Design\nroles:\n  - role_id: architect\n    required: true\nphases: [kickoff]\n"
  )
  return dir
}

afterEach(async () => {
  for (const app of apps.splice(0)) await app.close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("registry routes", () => {
  it("returns role cards and task templates from the configured workspace", async () => {
    const root = registryWorkspace()
    const app = await buildApp({ dbPath: join(root, "app.db"), logger: false, workspaceRoot: root })
    apps.push(app)

    const roles = await app.inject({ method: "GET", url: "/api/roles" })
    expect(roles.statusCode).toBe(200)
    expect(roles.json()).toMatchObject([{ id: "architect", name: "Architect" }])

    const templates = await app.inject({ method: "GET", url: "/api/templates" })
    expect(templates.statusCode).toBe(200)
    expect(templates.json()).toMatchObject([{ id: "architecture-design", name: "Architecture Design" }])
  })
})

