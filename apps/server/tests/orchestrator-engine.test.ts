import { describe, expect, it } from "vitest"
import { OrchestratorEngine } from "../src/orchestrator/orchestrator-engine"

describe("OrchestratorEngine", () => {
  it("requests a blocking user decision before entering execution", () => {
    const orchestrator = new OrchestratorEngine()
    const event = orchestrator.requestExecutionDecision({
      taskRoomId: "task_0000000001",
      reason: "Agents have produced an implementation proposal."
    })

    expect(event.type).toBe("decision.requested")
    expect(event.actorType).toBe("orchestrator")
    expect(event.visibility).toBe("public")
    expect(event.payload).toMatchObject({
      blocking: true,
      title: "Enter execution phase",
      reason: "Agents have produced an implementation proposal.",
      defaultOptionId: "approve_execution"
    })
  })
})
