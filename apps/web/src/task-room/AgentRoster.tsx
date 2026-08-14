import type { BaseEvent } from "@maw/shared/events"

type AgentRosterProps = {
  events?: BaseEvent[]
}

const defaultAgents = ["Orchestrator", "Architect", "Reviewer"]

export function AgentRoster({ events = [] }: AgentRosterProps) {
  const startedAgents = events
    .filter(event => event.type === "agent.started")
    .map(event => event.payload.agentId)
    .filter((agentId): agentId is string => typeof agentId === "string")
  const agents = [...defaultAgents, ...new Set(startedAgents)]

  return (
    <aside className="panel agent-roster">
      <h2>Agents</h2>
      <ul>
        {agents.map((agent, index) => (
          <li key={agent}>
            <span className={`agent-dot ${agentDotClass(index)}`} />
            <span>{agent}</span>
          </li>
        ))}
      </ul>
    </aside>
  )
}

function agentDotClass(index: number): string {
  if (index === 0) return "agent-dot-orchestrator"
  if (index === 1) return "agent-dot-architect"
  if (index === 2) return "agent-dot-reviewer"
  return "agent-dot-runtime"
}
