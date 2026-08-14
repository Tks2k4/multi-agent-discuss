import { describe, expect, it } from "vitest"
import { createId } from "../src/ids"

describe("createId", () => {
  it("creates readable IDs with the requested prefix", () => {
    const id = createId("task")
    expect(id).toMatch(/^task_[a-z0-9]{10}$/)
  })
})
