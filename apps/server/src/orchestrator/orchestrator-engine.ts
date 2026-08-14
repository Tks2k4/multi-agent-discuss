import type { BaseEvent } from "@maw/shared/events"
import { createId } from "@maw/shared/ids"

export class OrchestratorEngine {
  requestExecutionDecision(input: { taskRoomId: string; reason: string }): BaseEvent {
    return {
      id: createId("event"),
      taskRoomId: input.taskRoomId,
      type: "decision.requested",
      actorType: "orchestrator",
      actorId: "orchestrator_default",
      timestamp: new Date().toISOString(),
      visibility: "public",
      payload: {
        title: "Enter execution phase",
        reason: input.reason,
        blocking: true,
        requestedBy: "orchestrator",
        relatedEvents: [],
        options: [
          {
            id: "approve_execution",
            label: "Approve execution",
            description: "Allow implementation agents to start work in isolated worktrees.",
            recommended: true
          },
          {
            id: "ask_more",
            label: "Ask for more discussion",
            description: "Keep the room in discussion mode and request more detail."
          }
        ],
        defaultOptionId: "approve_execution"
      }
    }
  }
}
