export type OrchestratorStrategy = "rule-only" | "assisted" | "agent-host" | "custom"

export type TurnAssignment = {
  agentId: string
  reason: string
}
