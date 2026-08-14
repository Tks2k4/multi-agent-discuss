import { describe, expect, it } from "vitest"
import { isPublicTimelineEvent } from "../src/events"

describe("isPublicTimelineEvent", () => {
  it("includes user messages, agent messages, decisions, summaries, artifacts, and selected errors", () => {
    expect(isPublicTimelineEvent("message.user")).toBe(true)
    expect(isPublicTimelineEvent("message.agent")).toBe(true)
    expect(isPublicTimelineEvent("decision.requested")).toBe(true)
    expect(isPublicTimelineEvent("orchestrator.summary_created")).toBe(true)
    expect(isPublicTimelineEvent("artifact.created")).toBe(true)
    expect(isPublicTimelineEvent("pty.output")).toBe(false)
  })
})
