import type { FormEvent } from "react"
import { useState } from "react"

export type CreateTaskInput = {
  title: string
  goal: string
  templateId: string
  workspacePath: string
}

export function CreateTaskView({ onCreate }: { onCreate: (input: CreateTaskInput) => void | Promise<void> }) {
  const [title, setTitle] = useState("")
  const [goal, setGoal] = useState("")
  const [templateId, setTemplateId] = useState("architecture-design")
  const [workspacePath, setWorkspacePath] = useState("E:/muti-agent")

  function submit(event: FormEvent) {
    event.preventDefault()
    void onCreate({ title, goal, templateId, workspacePath })
  }

  return (
    <main className="page-shell create-page">
      <form className="create-task-form" onSubmit={submit}>
        <header>
          <p className="section-label">New task room</p>
          <h1>Create task</h1>
        </header>
        <label>
          Title
          <input value={title} onChange={event => setTitle(event.target.value)} />
        </label>
        <label>
          Goal
          <textarea value={goal} onChange={event => setGoal(event.target.value)} />
        </label>
        <label>
          Template
          <input value={templateId} onChange={event => setTemplateId(event.target.value)} />
        </label>
        <label>
          Workspace
          <input value={workspacePath} onChange={event => setWorkspacePath(event.target.value)} />
        </label>
        <button className="primary-button" type="submit">
          Create
        </button>
      </form>
    </main>
  )
}
