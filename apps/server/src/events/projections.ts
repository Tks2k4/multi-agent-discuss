import type { BaseEvent } from "@maw/shared/events"
import { isPublicTimelineEvent } from "@maw/shared/events"

export function projectTimeline(events: BaseEvent[]): BaseEvent[] {
  return events.filter(event => event.visibility === "public" && isPublicTimelineEvent(event.type))
}
