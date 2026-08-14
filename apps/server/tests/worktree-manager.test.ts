import { describe, expect, it } from "vitest"
import { parseDiffStat } from "../src/workspace/worktree-manager"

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
