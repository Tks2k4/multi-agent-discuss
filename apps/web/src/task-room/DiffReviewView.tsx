export type DiffSummary = {
  title: string
  summary: string
}

type DiffReviewViewProps = {
  summaries?: DiffSummary[]
}

export function DiffReviewView({ summaries = [] }: DiffReviewViewProps) {
  return (
    <details className="drawer">
      <summary>Diff review</summary>
      {summaries.length === 0 ? (
        <p>No worktree changes yet.</p>
      ) : (
        <ul className="diff-summary-list">
          {summaries.map(summary => (
            <li key={`${summary.title}:${summary.summary}`}>
              <strong>{summary.title}</strong>
              <span>{summary.summary}</span>
            </li>
          ))}
        </ul>
      )}
    </details>
  )
}