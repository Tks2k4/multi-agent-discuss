export type ArtifactPanelItem = {
  title: string
  path: string
}

type ArtifactPanelProps = {
  artifacts?: ArtifactPanelItem[]
}

export function ArtifactPanel({ artifacts = [] }: ArtifactPanelProps) {
  return (
    <section className="panel">
      <h2>Artifacts</h2>
      {artifacts.length === 0 ? (
        <p>No artifacts yet.</p>
      ) : (
        <ul className="artifact-list">
          {artifacts.map(artifact => (
            <li className="artifact-card" key={`${artifact.path}:${artifact.title}`}>
              <strong>{artifact.title}</strong>
              <code className="artifact-path">{artifact.path}</code>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}