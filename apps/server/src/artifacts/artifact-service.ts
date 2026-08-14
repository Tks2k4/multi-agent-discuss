import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"

export class ArtifactService {
  constructor(private readonly workspaceRoot: string) {}

  writeReport(taskRoomId: string, markdown: string): string {
    const dir = join(this.workspaceRoot, ".multi-agent", "tasks", taskRoomId)
    mkdirSync(dir, { recursive: true })
    const path = join(dir, "report.md")
    writeFileSync(path, markdown, "utf8")
    return path
  }
}
