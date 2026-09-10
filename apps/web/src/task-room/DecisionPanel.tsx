import { useState } from "react"
import type { DecisionProjection } from "@maw/shared/room-state"
import { requestDecision, resolveDecision } from "../api/client.js"

type DecisionPanelProps = {
  taskRoomId: string
  decisions: DecisionProjection[]
}

export function DecisionPanel({ taskRoomId, decisions }: DecisionPanelProps) {
  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const all = decisions ?? []
  const pending = all.filter(decision => decision.status === "pending")

  async function handleRequest() {
    setBusy("request")
    setNotice(null)
    try {
      await requestDecision(taskRoomId, "Start execution phase")
      setNotice("Decision request published.")
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Failed to request decision")
    } finally {
      setBusy(null)
    }
  }

  async function handleResolve(requestEventId: string, optionId: string) {
    setBusy(`resolve:${requestEventId}`)
    setNotice(null)
    try {
      await resolveDecision(taskRoomId, requestEventId, optionId)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Failed to resolve decision")
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="panel">
      <h2>Decisions</h2>
      {notice && <p className="diff-notice">{notice}</p>}
      <button
        className="secondary-button decision-request"
        type="button"
        disabled={busy === "request"}
        onClick={handleRequest}
      >
        Request execution decision
      </button>
      {pending.length === 0 && all.length === 0 ? (
        <p>No decisions yet.</p>
      ) : (
        <ul className="decision-list">
          {all.map(decision => (
            <li className="decision-card" key={decision.requestEventId}>
              <strong>{decision.title}</strong>
              {decision.reason && <p className="decision-reason">{decision.reason}</p>}
              {decision.status === "pending" ? (
                <div className="decision-actions">
                  {decision.options.map(option => (
                    <button
                      className={option.id === decision.defaultOptionId ? "primary-button" : "secondary-button"}
                      key={option.id}
                      type="button"
                      disabled={busy === `resolve:${decision.requestEventId}`}
                      onClick={() => handleResolve(decision.requestEventId, option.id)}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="decision-resolved">
                  Resolved: {decision.selectedOptionId ?? "—"}
                  {decision.resolvedBy ? ` by ${decision.resolvedBy}` : ""}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
