import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { ArtifactService } from "../src/artifacts/artifact-service"

const dirs: string[] = []

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("ArtifactService", () => {
  it("writes a task report to the task artifact directory", () => {
    const root = mkdtempSync(join(tmpdir(), "maw-artifact-"))
    dirs.push(root)
    const service = new ArtifactService(root)

    const path = service.writeReport("task_0000000001", "# Report\n\nDone.")

    expect(readFileSync(path, "utf8")).toContain("Done.")
    expect(path).toContain(join(".multi-agent", "tasks", "task_0000000001", "report.md"))
  })
})
