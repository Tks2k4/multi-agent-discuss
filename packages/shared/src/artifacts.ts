export type ArtifactKind = "report" | "decision_log" | "markdown" | "patch" | "diff" | "risk_list" | "test_report"

export type Artifact = {
  id: string
  taskRoomId: string
  kind: ArtifactKind
  title: string
  path: string
  sourceEventId?: string
  createdBy: string
  createdAt: string
}
