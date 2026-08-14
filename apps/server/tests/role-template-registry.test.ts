import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { RoleRegistry } from "../src/registry/role-registry"
import { TemplateRegistry } from "../src/registry/template-registry"

const dirs: string[] = []

function workspace() {
  const dir = mkdtempSync(join(tmpdir(), "maw-registry-"))
  dirs.push(dir)
  mkdirSync(join(dir, ".multi-agent", "roles"), { recursive: true })
  mkdirSync(join(dir, ".multi-agent", "templates"), { recursive: true })
  writeFileSync(
    join(dir, ".multi-agent", "roles", "reviewer.yaml"),
    [
      "id: reviewer",
      "name: Reviewer",
      "description: Finds risks",
      "permissions:",
      "  can_edit_files: false"
    ].join("\n")
  )
  writeFileSync(
    join(dir, ".multi-agent", "templates", "code-review.yaml"),
    [
      "id: code-review",
      "name: Code Review",
      "roles:",
      "  - role_id: reviewer",
      "    required: true",
      "phases:",
      "  - kickoff",
      "  - review"
    ].join("\n")
  )
  return dir
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("registries", () => {
  it("loads role cards and templates from YAML", () => {
    const root = workspace()

    expect(new RoleRegistry(root).list()).toMatchObject([
      {
        id: "reviewer",
        name: "Reviewer",
        description: "Finds risks",
        permissions: { can_edit_files: false }
      }
    ])
    expect(new TemplateRegistry(root).list()).toMatchObject([
      {
        id: "code-review",
        name: "Code Review",
        roles: [{ role_id: "reviewer", required: true }],
        phases: ["kickoff", "review"]
      }
    ])
  })
})

