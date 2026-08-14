import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { ApprovalService } from "../src/approvals/approval-service"
import { openDatabase } from "../src/db/connection"
import { migrate } from "../src/db/migrations"

const dirs: string[] = []
const dbs: Array<{ close(): void }> = []

function service() {
  const dir = mkdtempSync(join(tmpdir(), "maw-approval-"))
  dirs.push(dir)
  const db = openDatabase(join(dir, "app.db"))
  dbs.push(db)
  migrate(db)
  return new ApprovalService(db)
}

afterEach(() => {
  for (const db of dbs.splice(0)) db.close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("ApprovalService", () => {
  it("requests and resolves approvals", () => {
    const approvals = service()
    const approval = approvals.request({
      taskRoomId: "task_0000000001",
      requestEventId: "event_0000000001",
      riskLevel: "high",
      title: "Run implementation commands",
      requestedAction: { command: "npm test" }
    })

    expect(approval.status).toBe("pending")

    approvals.resolve(approval.id, "approved", "user_local")

    expect(approvals.get(approval.id)).toMatchObject({
      id: approval.id,
      status: "approved",
      resolvedBy: "user_local",
      requestedAction: { command: "npm test" }
    })
  })
})
