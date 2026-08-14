import type { BaseEvent } from "@maw/shared/events"
import type { TaskRoom } from "@maw/shared/task-room"

export function renderTaskReport(taskRoom: TaskRoom, events: BaseEvent[]): string {
  const decisions = events.filter(event => event.type === "decision.resolved").length
  const artifacts = events.filter(event => event.type.startsWith("artifact.")).length
  return [
    `# ${taskRoom.title}`,
    "",
    `Goal: ${taskRoom.goal}`,
    "",
    `Status: ${taskRoom.status}`,
    "",
    `Events recorded: ${events.length}`,
    `Decisions resolved: ${decisions}`,
    `Artifacts recorded: ${artifacts}`,
    "",
    "## Timeline",
    "",
    ...events.map(event => `- ${event.timestamp} ${event.type} by ${event.actorId}`)
  ].join("\n")
}
