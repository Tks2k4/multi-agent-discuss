import type { AgentAdapterDescriptor } from "@maw/shared/agents"
import type { TaskRoomState } from "@maw/shared/api"
import type { BaseEvent } from "@maw/shared/events"
import { useEffect, useMemo, useState } from "react"
import {
  exportTaskRoom,
  listAgentAdapters,
  listRoles,
  listSessions,
  sendSessionInput,
  startAgentSession,
  stopSession,
  type RoleCardDto,
  type RuntimeSessionDto
} from "../api/client.js"
import { AgentRoster } from "./AgentRoster.js"
import { ApprovalPanel } from "./ApprovalPanel.js"
import { ArtifactPanel, type ArtifactPanelItem } from "./ArtifactPanel.js"
import { DecisionPanel } from "./DecisionPanel.js"
import { DiffReviewView, type DiffSummary } from "./DiffReviewView.js"
import { MessageTimeline } from "./MessageTimeline.js"
import { TerminalDrawer } from "./TerminalDrawer.js"

export function TaskRoomView({ snapshot }: { snapshot: TaskRoomState }) {
  const terminalChunks = getTerminalChunks(snapshot.events)
  const artifacts = getArtifacts(snapshot.events)
  const diffSummaries = getDiffSummaries(snapshot.events)
  const worktrees = snapshot.worktrees ?? []
  const approvals = snapshot.approvals ?? []

  async function handleExport() {
    const data = await exportTaskRoom(snapshot.taskRoom.id)
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement("a")
    anchor.href = url
    anchor.download = `${snapshot.taskRoom.id}.json`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  return (
    <main className="task-room">
      <header className="task-header">
        <div>
          <p className="section-label">{snapshot.taskRoom.templateId}</p>
          <h1>{snapshot.taskRoom.title}</h1>
          <p>{snapshot.taskRoom.goal}</p>
        </div>
        <span className="status-chip">{snapshot.taskRoom.status}</span>
        <button className="secondary-button" type="button" onClick={handleExport}>
          Export JSON
        </button>
      </header>
      <AgentRoster events={snapshot.events} />
      <section className="chat-column">
        <MessageTimeline events={snapshot.events} />
        <TerminalDrawer chunks={terminalChunks} />
        <DiffReviewView taskRoomId={snapshot.taskRoom.id} summaries={diffSummaries} worktrees={worktrees} />
      </section>
      <aside className="side-column">
        <RuntimePanel snapshot={snapshot} />
        <DecisionPanel taskRoomId={snapshot.taskRoom.id} decisions={snapshot.decisions} />
        <ApprovalPanel taskRoomId={snapshot.taskRoom.id} approvals={approvals} />
        <ArtifactPanel artifacts={artifacts} />
      </aside>
    </main>
  )
}

function RuntimePanel({ snapshot }: { snapshot: TaskRoomState }) {
  const [adapters, setAdapters] = useState<AgentAdapterDescriptor[]>([])
  const [roles, setRoles] = useState<RoleCardDto[]>([])
  const [sessions, setSessions] = useState<RuntimeSessionDto[]>([])
  const [selectedAdapterId, setSelectedAdapterId] = useState("")
  const [selectedRoleId, setSelectedRoleId] = useState("")
  const [selectedSessionId, setSelectedSessionId] = useState("")
  const [command, setCommand] = useState("")
  const [followUp, setFollowUp] = useState("")
  const [busyAction, setBusyAction] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true
    Promise.all([listAgentAdapters(), listRoles(), listSessions(snapshot.taskRoom.id)])
      .then(([adapterList, roleList, sessionList]) => {
        if (!mounted) return
        setAdapters(adapterList)
        setRoles(roleList)
        setSessions(sessionList)
        setSelectedAdapterId(current => current || adapterList[0]?.id || "")
        setSelectedRoleId(current => current || roleList[0]?.id || "")
        setSelectedSessionId(current => current || sessionList[0]?.id || "")
      })
      .catch(() => {
        if (!mounted) return
        setAdapters([])
        setRoles([])
        setSessions([])
      })
    return () => {
      mounted = false
    }
  }, [snapshot.taskRoom.id])

  const selectedAdapter = adapters.find(adapter => adapter.id === selectedAdapterId)
  const selectedSession = useMemo(() => {
    return sessions.find(session => session.id === selectedSessionId) ?? sessions[0]
  }, [selectedSessionId, sessions])
  const commandValue = command.trim()
  const canStart = selectedAdapterId.length > 0 && (commandValue.length > 0 || Boolean(selectedAdapter?.defaultCommand))
  const canSend = Boolean(selectedSession && selectedSession.status === "running" && followUp.trim().length > 0)
  const canStop = Boolean(selectedSession && selectedSession.status === "running")

  async function handleStart() {
    if (!canStart) return
    setBusyAction("start")
    try {
      const result = await startAgentSession(snapshot.taskRoom.id, {
        adapterId: selectedAdapterId,
        roleId: selectedRoleId || undefined,
        command: commandValue || undefined,
        cwd: snapshot.taskRoom.workspacePath
      })
      const session = result.session
      if (session) {
        setSessions(current => upsertSession(current, session))
        setSelectedSessionId(session.id)
      }
    } finally {
      setBusyAction(null)
    }
  }

  async function handleSend() {
    if (!selectedSession || !canSend) return
    const content = followUp.trim()
    setBusyAction("send")
    try {
      const result = await sendSessionInput(snapshot.taskRoom.id, selectedSession.id, content)
      const session = result.session
      if (session) setSessions(current => upsertSession(current, session))
      setFollowUp("")
    } finally {
      setBusyAction(null)
    }
  }

  async function handleStop() {
    if (!selectedSession || !canStop) return
    setBusyAction("stop")
    try {
      const result = await stopSession(snapshot.taskRoom.id, selectedSession.id)
      const session = result.session
      if (session) setSessions(current => upsertSession(current, session))
    } finally {
      setBusyAction(null)
    }
  }

  return (
    <section className="panel runtime-panel">
      <h2>Runtime</h2>
      <div className="runtime-form">
        <label className="runtime-field">
          <span>Adapter</span>
          <select value={selectedAdapterId} onChange={event => setSelectedAdapterId(event.target.value)}>
            {adapters.map(adapter => (
              <option key={adapter.id} value={adapter.id}>
                {adapter.displayName}
              </option>
            ))}
          </select>
        </label>
        <label className="runtime-field">
          <span>Role</span>
          <select value={selectedRoleId} onChange={event => setSelectedRoleId(event.target.value)}>
            <option value="">Unassigned</option>
            {roles.map(role => (
              <option key={role.id} value={role.id}>
                {role.name}
              </option>
            ))}
          </select>
        </label>
        <label className="runtime-field">
          <span>Command</span>
          <input
            value={command}
            onChange={event => setCommand(event.target.value)}
            placeholder={selectedAdapter?.defaultCommand?.command ?? "local command"}
          />
        </label>
        <button className="primary-button runtime-action" type="button" disabled={!canStart || busyAction === "start"} onClick={handleStart}>
          Start
        </button>
      </div>

      <div className="session-list" aria-label="Sessions">
        {sessions.length === 0 ? (
          <p>No sessions</p>
        ) : (
          sessions.map(session => (
            <button
              className="session-card"
              key={session.id}
              type="button"
              onClick={() => setSelectedSessionId(session.id)}
              aria-pressed={selectedSession?.id === session.id}
            >
              <span>{session.agentId}</span>
              <strong>{session.status}</strong>
            </button>
          ))
        )}
      </div>

      <label className="runtime-field">
        <span>Follow-up input</span>
        <textarea value={followUp} onChange={event => setFollowUp(event.target.value)} />
      </label>
      <div className="runtime-actions">
        <button className="secondary-button" type="button" disabled={!canSend || busyAction === "send"} onClick={handleSend}>
          Send
        </button>
        <button className="danger-button" type="button" disabled={!canStop || busyAction === "stop"} onClick={handleStop}>
          Stop
        </button>
      </div>
    </section>
  )
}

function upsertSession(sessions: RuntimeSessionDto[], next: RuntimeSessionDto): RuntimeSessionDto[] {
  const exists = sessions.some(session => session.id === next.id)
  return exists ? sessions.map(session => (session.id === next.id ? next : session)) : [...sessions, next]
}

function getTerminalChunks(events: BaseEvent[]): string[] {
  return events
    .filter(event => event.type === "pty.output")
    .map(event => event.payload.chunk)
    .filter((chunk): chunk is string => typeof chunk === "string" && chunk.length > 0)
}

function getArtifacts(events: BaseEvent[]): ArtifactPanelItem[] {
  return events
    .filter(event => event.type === "artifact.created" || event.type === "artifact.updated")
    .map(event => ({
      title: stringPayload(event.payload, "title", "Artifact"),
      path: stringPayload(event.payload, "path", "")
    }))
    .filter(artifact => artifact.path.length > 0)
}

function getDiffSummaries(events: BaseEvent[]): DiffSummary[] {
  return events.filter(event => event.type === "worktree.diff_updated").map((event, index) => {
    const statPayload = recordPayload(event.payload, "diffStat") ?? event.payload
    const filesChanged = numberPayload(statPayload, "filesChanged") ?? numberPayload(statPayload, "files")
    const insertions = numberPayload(statPayload, "insertions") ?? numberPayload(statPayload, "added")
    const deletions = numberPayload(statPayload, "deletions") ?? numberPayload(statPayload, "removed")
    return {
      title: stringPayload(event.payload, "title", `Diff ${index + 1}`),
      summary: stringPayload(event.payload, "summary", formatDiffSummary(filesChanged, insertions, deletions))
    }
  })
}

function formatDiffSummary(filesChanged?: number, insertions?: number, deletions?: number): string {
  if (filesChanged === undefined && insertions === undefined && deletions === undefined) return "Diff updated"
  return [
    filesChanged === undefined ? undefined : `${filesChanged} ${plural(filesChanged, "file")} changed`,
    insertions === undefined ? undefined : `${insertions} ${plural(insertions, "insertion")}`,
    deletions === undefined ? undefined : `${deletions} ${plural(deletions, "deletion")}`
  ]
    .filter((part): part is string => part !== undefined)
    .join(", ")
}

function plural(count: number, singular: string): string {
  return count === 1 ? singular : `${singular}s`
}

function stringPayload(payload: Record<string, unknown>, key: string, fallback: string): string {
  const value = payload[key]
  return typeof value === "string" && value.length > 0 ? value : fallback
}

function numberPayload(payload: Record<string, unknown>, key: string): number | undefined {
  const value = payload[key]
  return typeof value === "number" ? value : undefined
}

function recordPayload(payload: Record<string, unknown>, key: string): Record<string, unknown> | undefined {
  const value = payload[key]
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined
}