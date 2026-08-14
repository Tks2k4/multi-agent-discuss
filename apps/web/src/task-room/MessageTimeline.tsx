import type { BaseEvent } from "@maw/shared/events"

export function MessageTimeline({ events }: { events: BaseEvent[] }) {
  const timelineEvents = events.filter(event => event.type !== "pty.output")

  return (
    <section className="message-timeline" aria-label="Message timeline">
      {timelineEvents.map(event => (
        <article className="message" key={event.id}>
          <div className="message-meta">
            <span>{event.actorId}</span>
            <span>{event.type}</span>
          </div>
          <div className="message-content">{String(event.payload.content ?? event.payload.title ?? "")}</div>
        </article>
      ))}
    </section>
  )
}
