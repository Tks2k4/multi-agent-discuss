import { useState } from "react"
import type { WorktreeSummary } from "@maw/shared/room-state"
import {
  createWorktree,
  discardWorktree,
  getWorktreePatch,
  requestWorktreeMerge,
  scanWorktreeDiff
} from "../api/client.js"

export type DiffSummary = {
  title: string
  summary: string
}

type DiffReviewViewProps = {
  taskRoomId: string
  summaries?: DiffSummary[]
  worktrees?: WorktreeSummary[]
}

export function DiffReviewView({ taskRoomId, summaries = [], worktrees = [] }: DiffReviewViewProps) {
  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [newAgentId, setNewAgentId] = useState("")

  async function run(action: string, fn: () => Promise<unknown>) {
    setBusy(action)
    setNotice(null)
    try {
      const result = await fn()
      if (result && typeof result === "object" && "status" in result && (result as { status: string }).status === "approval_required") {
        setNotice("Merge request sent. Approve it in the Approvals panel.")
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Action failed")
    } finally {
      setBusy(null)
    }
  }

  async function copyPatch(agentId: string) {
    await run(`copy:${agentId}`, async () => {
      const { patch } = await getWorktreePatch(taskRoomId, agentId)
      await navigator.clipboard.writeText(patch)
      setNotice(`Patch for ${agentId} copied to clipboard.`)
    })
  }

  async function handleCreateWorktree() {
    const agentId = newAgentId.trim()
    if (!agentId) return
    await run(`create:${agentId}`, async () => {
      await createWorktree(taskRoomId, agentId)
      setNewAgentId("")
      setNotice(`Worktree for ${agentId} created.`)
    })
  }

  return (
    <details className="drawer" open={worktrees.length > 0}>
      <summary>Diff review</summary>

      {notice && <p className="diff-notice">{notice}</p>}

      <div className="worktree-create">
        <input
          value={newAgentId}
          onChange={event => setNewAgentId(event.target.value)}
          placeholder="agent id"
          aria-label="Agent id for new worktree"
        />
        <button
          className="secondary-button"
          type="button"
          disabled={!newAgentId.trim() || busy === `create:${newAgentId.trim()}`}
          onClick={handleCreateWorktree}
        >
          Create worktree
        </button>
      </div>

      {worktrees.length === 0 && summaries.length === 0 ? (
        <p>No worktree changes yet.</p>
      ) : (
        <>
          {summaries.length > 0 && (
            <ul className="diff-summary-list">
              {summaries.map(summary => (
                <li key={`${summary.title}:${summary.summary}`}>
                  <strong>{summary.title}</strong>
                  <span>{summary.summary}</span>
                </li>
              ))}
            </ul>
          )}

          {worktrees.length > 0 && (
            <div className="worktree-list">
              {worktrees.map(worktree => (
                <div className="worktree-card" key={worktree.agentId}>
                  <div className="worktree-card-header">
                    <strong>{worktree.agentId}</strong>
                    <code>{worktree.path}</code>
                  </div>
                  <p className="worktree-diff">
                    {worktree.diffStat
                      ? `${worktree.diffStat.filesChanged} files changed, +${worktree.diffStat.insertions}/-${worktree.diffStat.deletions}`
                      : "No diff scanned yet."}
                  </p>
                  {worktree.merged || worktree.discarded ? (
                    <p className="worktree-diff">{worktree.merged ? "Merged and cleaned up." : "Discarded."}</p>
                  ) : (
                  <div className="worktree-actions">
                    <button
                      className="secondary-button"
                      type="button"
                      disabled={busy === `scan:${worktree.agentId}`}
                      onClick={() => run(`scan:${worktree.agentId}`, () => scanWorktreeDiff(taskRoomId, worktree.agentId))}
                    >
                      Scan diff
                    </button>
                    <button
                      className="secondary-button"
                      type="button"
                      disabled={busy === `copy:${worktree.agentId}`}
                      onClick={() => copyPatch(worktree.agentId)}
                    >
                      Copy patch
                    </button>
                    <button
                      className="primary-button"
                      type="button"
                      disabled={busy === `merge:${worktree.agentId}` || worktree.merged}
                      onClick={() => run(`merge:${worktree.agentId}`, () => requestWorktreeMerge(taskRoomId, worktree.agentId))}
                    >
                      {worktree.merged ? "Merged" : "Merge…"}
                    </button>
                    <button
                      className="danger-button"
                      type="button"
                      disabled={busy === `discard:${worktree.agentId}` || worktree.discarded}
                      onClick={() => run(`discard:${worktree.agentId}`, () => discardWorktree(taskRoomId, worktree.agentId))}
                    >
                      {worktree.discarded ? "Discarded" : "Discard"}
                    </button>
                  </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </details>
  )
}
