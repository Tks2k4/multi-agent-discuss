import { useState } from "react"
import type { Approval } from "@maw/shared/approvals"
import { resolveApproval, type ApprovalResolveStatus } from "../api/client.js"

type ApprovalPanelProps = {
  taskRoomId: string
  approvals: Approval[]
}

export function ApprovalPanel({ taskRoomId, approvals }: ApprovalPanelProps) {
  const [busyId, setBusyId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  async function resolve(id: string, status: ApprovalResolveStatus) {
    setBusyId(id)
    setNotice(null)
    try {
      await resolveApproval(taskRoomId, id, status)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Failed to resolve approval")
    } finally {
      setBusyId(null)
    }
  }

  const pending = approvals.filter(approval => approval.status === "pending")

  return (
    <section className="panel">
      <h2>Approvals</h2>
      {notice && <p className="diff-notice">{notice}</p>}
      {pending.length === 0 ? (
        <p>No pending approvals.</p>
      ) : (
        <ul className="approval-list">
          {pending.map(approval => (
            <li className="approval-card" key={approval.id}>
              <strong>{approval.title}</strong>
              <span className={`risk-chip risk-${approval.riskLevel}`}>{approval.riskLevel}</span>
              <code>{JSON.stringify(approval.requestedAction)}</code>
              <div className="approval-actions">
                <button
                  className="primary-button"
                  type="button"
                  disabled={busyId === approval.id}
                  onClick={() => resolve(approval.id, "approved")}
                >
                  Approve
                </button>
                <button
                  className="danger-button"
                  type="button"
                  disabled={busyId === approval.id}
                  onClick={() => resolve(approval.id, "rejected")}
                >
                  Reject
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
