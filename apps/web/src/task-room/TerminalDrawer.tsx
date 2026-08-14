type TerminalDrawerProps = {
  chunks?: string[]
}

export function TerminalDrawer({ chunks = [] }: TerminalDrawerProps) {
  return (
    <details className="drawer">
      <summary>Terminal details</summary>
      <pre>{chunks.length > 0 ? chunks.join("\n") : "No terminal output selected."}</pre>
    </details>
  )
}