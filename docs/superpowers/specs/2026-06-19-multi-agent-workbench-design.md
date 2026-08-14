# Multi-Agent Workbench Design

Date: 2026-06-19

Status: Draft approved for review

## 1. Vision

This project is a local-first, open-source-friendly multi-agent collaboration workbench. A user can create a task room in a browser, invite different agent systems such as Claude Code, Codex CLI, GLM CLI, Cursor-style agents, Harness-style agents, or custom agents, and assign each one a role. The agents then discuss, critique, execute subtasks, review outputs, and produce a traceable task package.

The first product shape is a personal local workbench rather than a cloud service. It should be easy to run on a developer machine, easy to inspect, and safe enough for real project work. The design keeps cloud, team, and plugin ecosystem paths open, but the MVP focuses on proving the local multi-agent workflow.

The core experience is not "several terminals on one page." It is a structured collaboration system with roles, orchestration, event history, worktree isolation, approval gates, and durable artifacts.

## 2. Product Principles

- Local-first by default.
- Browser-based user interface.
- CLI agent integration first, broader agent integration later.
- Persistent interactive sessions for CLI agents.
- Event log as the system source of truth.
- Group-chat experience for humans, structured events for the platform.
- Editable role cards and task templates.
- Orchestrator automates flow, user owns critical decisions.
- Worktree isolation for code-writing tasks.
- Risk-based approvals before irreversible or high-risk actions.
- Human-readable configuration and artifacts.

## 3. Core Concepts

### Workspace

A local project space containing platform configuration, role cards, task templates, SQLite state, generated artifacts, logs, and worktrees.

### Task Room

A collaborative room for one task. It contains the goal, members, message timeline, decisions, approvals, artifacts, worktree state, and audit trail.

### Agent Instance

An agent running inside a task room. It binds together an agent adapter, role card, persistent session, current status, working directory, and permission policy.

### Agent Adapter

An integration layer that turns a specific agent system into a common platform interface. The MVP prioritizes PTY-controlled CLI agents, but the registry must also support local API, editor bridge, cloud API, and custom adapters.

### Role Card

A YAML-defined role profile. It contains the role name, responsibility, prompt, speaking style, available actions, permissions, and decision boundaries.

### Task Template

A reusable task setup. It defines default roles, phases, workspace strategy, orchestration strategy, and expected artifact types.

### Orchestrator

The task host. It assigns turns, summarizes discussion, detects disagreements, requests decisions, and coordinates execution. The default orchestrator combines a rule-based state machine with optional LLM or CLI-agent assistance.

### Event Log

The append-only record of what happened. User messages, agent messages, PTY output, approvals, decisions, worktree updates, errors, and artifacts are all represented as events.

### Artifact

A durable task output. Artifacts may include a task report, design document, decision log, patch, diff summary, risk list, test report, or follow-up task list.

## 4. High-Level Architecture

The system uses an event-driven local web architecture.

```mermaid
flowchart LR
  UI["Web App"]
  API["Backend API"]
  BUS["Event Bus / Event Store"]
  ORCH["Orchestrator Engine"]
  SESS["Session Manager"]
  ADAPT["Agent Adapter Registry"]
  PTY["Persistent PTY Sessions"]
  WORK["Workspace / Worktree Manager"]
  SAFE["Safety & Approval Manager"]
  ART["Artifact Manager"]
  CFG["Role & Template Registry"]

  UI <--> API
  API <--> BUS
  API <--> CFG
  BUS --> ORCH
  ORCH --> SESS
  SESS --> ADAPT
  ADAPT --> PTY
  SESS --> BUS
  PTY --> BUS
  ORCH <--> SAFE
  SAFE <--> UI
  ORCH <--> WORK
  WORK --> ART
  ART --> BUS
```

### Web App

The local browser workbench. It provides task creation, task rooms, group chat, agent roster, approvals, decisions, artifacts, terminal drawers, diff review, and role/template editors.

### Backend API

The server entry point for the UI. It exposes task, role, template, agent, approval, artifact, session, and worktree APIs. It streams real-time updates through WebSocket or SSE.

### Event Bus / Event Store

The append-only state backbone. Every meaningful state change is written as an event and then projected into views such as messages, approvals, current task status, artifact lists, and worktree summaries.

### Session Manager

The runtime owner for persistent agent sessions. It starts PTY processes, injects prompts, sends input, captures output, records heartbeats, detects idle or failure states, and stops sessions.

### Agent Adapter Registry

The compatibility layer for different agent systems. It hides CLI-specific or API-specific behavior behind common capabilities and lifecycle methods.

### Orchestrator Engine

The host for the task room. It drives phases, chooses speakers, asks for summaries, requests decisions, and transitions between discussion, execution, review, and finalization.

### Role & Template Registry

The file-backed registry for editable role cards and task templates. These files should be easy to read, version, copy, and share.

### Workspace / Worktree Manager

The module that applies workspace strategy. Discussion tasks may use shared context. Code tasks create separate git worktrees for each executing agent.

### Safety & Approval Manager

The policy module that classifies risky actions, creates approval requests, records user decisions, and exposes pending approvals to the UI.

### Artifact Manager

The module that writes, indexes, updates, and links durable outputs.

## 5. Module Boundaries

- The UI never directly controls PTY processes. It calls the Backend API, and backend actions are recorded as events.
- The Event Store is the source of truth for task history. Derived tables and UI state are projections.
- Agent adapters do not own task semantics. They only start agents, format input, parse output, and report capabilities.
- The Orchestrator can recommend and coordinate, but cannot bypass user decision gates.
- Safety policy must protect irreversible actions even when the executing agent is trusted.
- Important outputs must be stored as readable files, not only inside SQLite.

## 6. Event Protocol

All meaningful state changes are append-only events.

```ts
type BaseEvent = {
  id: string
  taskRoomId: string
  type: string
  actorType: "user" | "agent" | "orchestrator" | "system"
  actorId: string
  timestamp: string
  correlationId?: string
  causationId?: string
  visibility: "public" | "private" | "debug"
  payload: Record<string, unknown>
}
```

### Core Event Types

- `task.created`
- `task.started`
- `task.phase_changed`
- `task.completed`
- `task.cancelled`
- `agent.added`
- `agent.started`
- `agent.status_changed`
- `agent.stopped`
- `message.user`
- `message.agent`
- `pty.output`
- `orchestrator.turn_assigned`
- `orchestrator.summary_created`
- `decision.requested`
- `decision.resolved`
- `approval.requested`
- `approval.resolved`
- `worktree.created`
- `worktree.diff_updated`
- `artifact.created`
- `artifact.updated`
- `error.raised`

### Message Payload

The UI presents a group chat, but messages should remain structured.

```ts
type AgentMessagePayload = {
  format: "markdown"
  roleId: string
  roleName: string
  intent:
    | "proposal"
    | "critique"
    | "question"
    | "answer"
    | "status"
    | "summary"
    | "risk"
    | "decision_request"
  content: string
  references?: Array<{
    type: "event" | "file" | "artifact" | "url"
    target: string
    label?: string
  }>
  suggestedNextActions?: string[]
  structured?: boolean
}
```

### UI Projection

The main timeline shows:

- `message.user`
- `message.agent`
- `orchestrator.summary_created`
- `decision.requested`
- `decision.resolved`
- important artifact events
- selected error events

Raw `pty.output` events are recorded but shown by default inside an agent terminal drawer.

### Task Status Projection

Task state is derived from events:

- `Draft`
- `Starting`
- `Discussing`
- `WaitingForUserDecision`
- `Executing`
- `Reviewing`
- `Completed`
- `Failed`
- `Cancelled`

## 7. Agent Adapter Design

The platform must be agent-agnostic. The MVP prioritizes agents that can be controlled through persistent PTY sessions, but the architecture must also handle editor agents, local services, cloud agents, and custom open-source integrations.

```ts
type AgentAdapter = {
  id: string
  displayName: string
  kind: "pty-cli" | "cli-once" | "local-api" | "editor-bridge" | "cloud-api"
  capabilities: {
    supportsInteractiveSession: boolean
    supportsResume: boolean
    supportsStructuredOutput: boolean
    supportsFileEditing: boolean
    supportsProjectWorkspace: boolean
    supportsApprovalInterception?: boolean
  }
  buildStartCommand(config: AgentRuntimeConfig): StartCommand
  buildInitialPrompt(context: AgentLaunchContext): string
  formatUserInput(input: AgentInput): string
  parseOutput(chunk: PtyOutputChunk): AgentOutputEvent[]
  detectIdle?(recentOutput: PtyOutputChunk[]): boolean
  detectApprovalRequest?(recentOutput: PtyOutputChunk[]): ApprovalRequest | null
  stop(session: PtySession): Promise<void>
}
```

### Compatibility Tiers

#### Tier 1: PTY CLI Agents

Agents that can run as long-lived terminal sessions. These are the best MVP candidates.

Examples:

- Claude Code
- Codex CLI
- GLM CLI
- Aider
- OpenHands CLI if available in a local controllable form
- other terminal-native coding or reasoning agents

#### Tier 2: Editor or Local-Service Agents

Agents that live inside an editor or local service. They may require a bridge adapter.

Examples:

- Cursor-style agents
- Cline / Roo Code style agents
- Continue
- other IDE-integrated agents

#### Tier 3: Cloud or Platform Agents

Agents that run remotely and expose APIs, webhooks, or task synchronization.

Examples:

- Harness-style platform agents
- hosted coding agents
- remote research or automation agents

#### Tier 4: Custom Agents

Open-source users can define their own adapters with a startup command, input protocol, output parser, capability declaration, and workspace strategy.

### Agent Compatibility Matrix

Each adapter should be documented with this compatibility shape:

```ts
type AgentCompatibility = {
  agentName: string
  adapterType: "pty-cli" | "cli-once" | "local-api" | "editor-bridge" | "cloud-api"
  supportsPersistentSession: boolean
  supportsProjectWorkspace: boolean
  supportsFileEditing: boolean
  supportsStructuredOutput: boolean
  supportsApprovalInterception: boolean
  maturity: "mvp" | "experimental" | "planned"
}
```

## 8. Persistent PTY Session Design

The first implementation path uses long-lived PTY sessions. Each agent instance owns one session.

Session responsibilities:

- Start the command in the correct working directory.
- Inject the initial task context and role prompt.
- Send user or orchestrator input through the adapter.
- Capture raw output as `pty.output`.
- Parse structured output into `message.agent`.
- Track status: `starting`, `ready`, `busy`, `idle`, `waiting_approval`, `failed`, `stopped`.
- Keep sessions alive across UI refreshes.
- Stop sessions when the task ends or the user requests termination.

### Launch Context

Agent launch context includes:

- task goal
- current phase
- role card
- participant list
- workspace or worktree path
- output protocol
- safety policy summary
- collaboration rules
- decision boundaries

### Structured Output Contract

MVP agents should be prompted to wrap group-chat-visible content in a simple markup block:

```md
<agent-message intent="proposal">
The message for the task room goes here.
</agent-message>
```

If an agent does not follow this contract, the adapter can fall back to extracting stable output as an unstructured `message.agent` with `structured: false`.

The raw PTY log remains available for audit and debugging.

### Recovery Model

The MVP does not need perfect restoration of internal CLI state. It restores platform-level state:

- event history
- task phase
- current role roster
- worktree paths
- artifact index
- recent summaries
- raw PTY logs

If an agent process crashes, the platform can restart it and inject a current task summary.

## 9. Orchestrator Design

The Orchestrator is pluggable. The default strategy combines deterministic rules with optional LLM or agent assistance.

### Default Layers

#### Rule Engine

Controls:

- task phases
- turn assignment
- timeouts
- state transitions
- approval gates
- decision gates
- finalization criteria

#### LLM / Agent Assistant

Helps with:

- summarizing discussion
- proposing next speakers
- identifying disagreements
- asking follow-up questions
- drafting decision options
- drafting final reports

#### User Decision Gate

Requires user confirmation for:

- choosing a final plan
- entering execution
- approving high-risk commands
- installing dependencies
- merging or applying code changes
- ending the task
- splitting a task

### Typical Flow

1. User creates task and selects template, roles, agents, and workspace strategy.
2. Orchestrator creates a kickoff brief.
3. Session Manager starts agent sessions.
4. Orchestrator assigns discussion turns.
5. Agents speak from their roles.
6. Orchestrator creates summaries and identifies open questions.
7. User resolves blocking decisions.
8. Execution agents work inside worktrees when needed.
9. Reviewer agents inspect outputs and risks.
10. Artifact Manager generates the final task package.
11. User confirms completion or requests another iteration.

### Decision Request

```ts
type DecisionRequestPayload = {
  title: string
  reason: string
  options: Array<{
    id: string
    label: string
    description: string
    recommended?: boolean
    tradeoffs?: string[]
  }>
  defaultOptionId?: string
  blocking: boolean
  requestedBy: "orchestrator" | "agent" | "system"
  relatedEvents: string[]
}
```

User responses:

- `approve`
- `reject`
- `modify`
- `ask_more`
- `split_task`

### Orchestrator Strategies

- `RuleOnlyStrategy`: deterministic workflow, no LLM dependency.
- `AssistedStrategy`: default mode, rules plus LLM or CLI-agent assistance.
- `AgentHostStrategy`: a specific agent acts as host but remains constrained by platform gates.
- `CustomStrategy`: user-defined scheduling, voting, review, or workflow policy.

## 10. Safety, Worktree Isolation, and Approval Policy

The security model combines worktree isolation, risk-based approvals, and audit logs.

### Workspace Strategy

- Discussion tasks use shared context.
- Research and design tasks write primarily to task artifacts.
- Code implementation tasks create one git worktree per executing agent.
- Review agents can inspect diffs and artifacts without writing to the main workspace by default.
- Mixed tasks start with shared discussion and create worktrees when execution begins.

### Worktree Manager

Responsibilities:

- create agent-specific worktrees
- record base ref
- track diff state
- scan uncommitted changes
- collect test output
- produce patch files
- show changes in the UI
- support discard, continue, copy patch, or merge actions

Example path:

```txt
.multi-agent/worktrees/<task-id>/<agent-id>/
```

### Risk Levels

#### Low Risk: Auto-Allow

- read project files
- list directories
- run local tests
- run formatters
- write task artifacts
- edit files inside the agent's assigned worktree

#### Medium Risk: Record and Notify

- install dependencies
- run long-lived commands
- modify many files
- generate large files
- start local services

#### High Risk: Require Approval

- delete many files
- rewrite git history
- access sensitive paths outside the workspace
- download or upload over network
- push to a remote repository
- change global configuration
- run unknown scripts
- merge into the main workspace

#### Default Deny

- destructive system commands
- modifying system directories
- reading obvious secret files
- uploading keys or private project content without approval

### MVP Approval Implementation

The MVP should support:

- platform action approvals for merge, dependency install, task finalization, and risky workspace operations
- adapter-level detection of CLI approval prompts when possible
- clear UI for pending approvals
- event-backed approval history
- raw PTY visibility for cases that cannot be reliably intercepted

The MVP does not promise complete command sandboxing. Strong sandboxing is a later phase.

## 11. Persistence Design

Persistence uses SQLite plus human-readable files.

### Directory Structure

```txt
.multi-agent/
  config.yaml
  data/
    app.db
  roles/
    architect.yaml
    reviewer.yaml
    orchestrator.yaml
  templates/
    architecture-review.yaml
    code-implementation.yaml
    research-discussion.yaml
  tasks/
    <task-id>/
      report.md
      decisions.md
      artifacts/
      logs/
      patches/
  worktrees/
    <task-id>/
      <agent-id>/
docs/
  superpowers/
    specs/
```

### SQLite Tables

```sql
task_rooms(
  id,
  title,
  goal,
  template_id,
  status,
  workspace_path,
  created_at,
  updated_at
)

agents(
  id,
  task_room_id,
  adapter_id,
  role_id,
  display_name,
  status,
  worktree_path,
  pty_session_id,
  created_at,
  updated_at
)

events(
  id,
  task_room_id,
  type,
  actor_type,
  actor_id,
  timestamp,
  correlation_id,
  causation_id,
  visibility,
  payload_json
)

messages(
  id,
  task_room_id,
  event_id,
  sender_type,
  sender_id,
  role_id,
  intent,
  content_markdown,
  created_at
)

pty_sessions(
  id,
  task_room_id,
  agent_id,
  adapter_id,
  command_json,
  cwd,
  status,
  started_at,
  stopped_at,
  last_output_at
)

approvals(
  id,
  task_room_id,
  request_event_id,
  status,
  risk_level,
  title,
  requested_action_json,
  resolved_by,
  resolved_at
)

artifacts(
  id,
  task_room_id,
  kind,
  title,
  path,
  source_event_id,
  created_by,
  created_at
)

worktree_snapshots(
  id,
  task_room_id,
  agent_id,
  path,
  git_base_ref,
  diff_stat_json,
  last_scan_at
)
```

### Role Card Example

```yaml
id: reviewer
name: Reviewer
description: Finds risks, contradictions, missing tests, and unsafe assumptions.
default_agent_adapter: codex-cli
system_prompt: |
  You are the reviewer in a multi-agent task room.
  Focus on correctness, risk, and testability.
permissions:
  can_edit_files: false
  can_request_decision: true
  can_execute_commands: false
speaking:
  default_intents: ["critique", "risk", "question"]
  verbosity: concise
```

### Task Template Example

```yaml
id: architecture-design
name: Architecture Design
description: Multi-agent discussion for product and technical design.
default_workspace_strategy: shared-context
roles:
  - role_id: orchestrator
    required: true
  - role_id: architect
    required: true
  - role_id: reviewer
    required: true
  - role_id: researcher
    required: false
phases:
  - kickoff
  - proposal
  - critique
  - revision
  - user_decision
  - final_report
```

## 12. Web UI Information Architecture

### Home / Task List

Shows recent task rooms, status, template, participants, last update time, and final artifacts. Supports creating or resuming tasks.

### Create Task

User enters a goal, chooses workspace path, task template, role set, concrete agents, and workspace strategy.

### Task Room

The main page. It includes:

- task title and status
- current phase
- agent roster
- group chat timeline
- decision requests
- approvals
- artifact links
- worktree summaries
- controls for pause, continue, finalize, or cancel

Suggested layout:

```txt
+--------------------------------------------------------------+
| Task title / status / phase / controls                       |
+----------------------+-------------------------+-------------+
| Agent roster         | Chat message timeline   | Decisions   |
| - Orchestrator       | User / Agent messages   | Approvals   |
| - Architect          | Summaries               | Artifacts   |
| - Reviewer           | Decision requests       | Worktrees   |
| - Researcher         |                         |             |
+----------------------+-------------------------+-------------+
| Optional terminal drawer / diff drawer / artifact drawer     |
+--------------------------------------------------------------+
```

### Agent Terminal Drawer

Shows raw PTY output, current status, working directory, errors, and recent activity. It is hidden by default.

### Approval Center

Shows pending risky actions and decision gates. User can approve, reject, modify, or request more discussion.

### Artifacts View

Shows task report, decision log, markdown outputs, patches, risk lists, and follow-up tasks.

### Diff / Worktree Review

Shows agent-specific code changes, diff stats, test output, and options to copy patch, continue, discard, or merge.

### Role & Template Editor

Supports editing role cards and task templates through forms with YAML preview. The files remain human-readable.

## 13. MVP Scope

The MVP should prove this loop:

Create a local task room, start multiple persistent CLI agents, assign roles, conduct a group discussion, ask the user for critical decisions, optionally execute work inside isolated worktrees, review outputs, and generate a final task report.

### Must Include

- local Web App
- Backend API
- SQLite event store
- message projections
- task room page
- role card YAML files
- task template YAML files
- at least two adapters: a generic PTY CLI adapter and one specific common CLI-agent adapter
- persistent PTY Session Manager
- default `AssistedStrategy` Orchestrator
- user decision requests
- approval events
- worktree creation for code tasks
- diff scanning
- artifact generation
- task report generation
- Agent Compatibility Matrix
- audit logging
- basic error states

### Non-Goals

- cloud multi-tenancy
- user accounts
- billing
- full container sandbox
- perfect parsing for every agent
- complete support for every mainstream agent in the first release
- plugin marketplace
- complex organization-level permissions
- automatic push to remote repositories
- cross-device sync

## 14. MVP Implementation Specification

### Recommended Initial Stack

The final stack can be chosen during implementation planning, but a practical default is:

- TypeScript backend
- Node.js PTY management through a mature PTY library
- SQLite for local state
- React or another component-based web UI
- WebSocket or SSE for real-time updates
- YAML for role and template files
- Markdown for task reports

This stack fits the PTY-heavy local application shape and keeps the project accessible to open-source contributors.

### MVP Backend Modules

- `EventStore`
- `TaskRoomService`
- `RoleRegistry`
- `TemplateRegistry`
- `AgentRegistry`
- `SessionManager`
- `PtyAgentAdapter`
- `OrchestratorEngine`
- `ApprovalService`
- `WorkspaceManager`
- `WorktreeManager`
- `ArtifactService`
- `RealtimeGateway`

### MVP Frontend Views

- `TaskListView`
- `CreateTaskView`
- `TaskRoomView`
- `AgentRoster`
- `MessageTimeline`
- `DecisionPanel`
- `ApprovalPanel`
- `TerminalDrawer`
- `ArtifactPanel`
- `DiffReviewView`
- `RoleTemplateEditor`

### First Adapter Targets

The first two adapters should be:

1. Generic PTY CLI adapter configured by command, args, cwd, initial prompt, input template, and output extraction rules.
2. One specific high-value CLI coding agent adapter selected during implementation planning based on local availability and controllability.

Additional adapters can follow the compatibility matrix.

### First Task Templates

- Architecture Design
- Code Implementation
- Code Review
- Research Discussion

### First Role Cards

- Orchestrator
- Architect
- Implementer
- Reviewer
- Researcher
- Summarizer

## 15. Roadmap

### Phase 0: Research and Specification

- Complete this design.
- Create MVP implementation plan.
- Define agent compatibility matrix.
- Select the first concrete adapter targets.
- Decide the first technical stack.

### Phase 1: Single-Agent Room Skeleton

- Build local Web App and Backend API.
- Add SQLite event store.
- Create task rooms.
- Start one PTY agent.
- Capture raw PTY output.
- Show basic message timeline.

### Phase 2: Multi-Agent and Role Cards

- Add role card registry.
- Add task templates.
- Start multiple agents in one room.
- Add agent roster.
- Add structured message extraction.
- Add initial Orchestrator turn assignment.

### Phase 3: Decisions and Approvals

- Add decision request and resolution events.
- Add approval request and resolution events.
- Add approval center.
- Add risk levels.
- Add audit views.

### Phase 4: Worktree and Diff Review

- Create worktrees for code tasks.
- Scan diff state.
- Show per-agent changes.
- Generate patch artifacts.
- Support discard, continue, copy patch, and controlled merge flows.

### Phase 5: Compatibility Expansion

- Add more PTY CLI adapters.
- Add editor bridge experiments.
- Add cloud or platform adapter experiments.
- Document adapter maturity levels.

### Phase 6: Hardening and Open Source Readiness

- Improve crash recovery.
- Add tests.
- Add sample templates.
- Add adapter development guide.
- Add contribution guide.
- Add logging export.
- Add privacy and security documentation.

## 16. Risks and Open Design Notes

### PTY Control Variance

Different CLI agents behave differently. Some may support structured prompts well; others may emit noisy output or hide internal state. The adapter registry and compatibility matrix must make these differences explicit.

### Approval Interception Limits

The platform may not reliably intercept every command issued inside a CLI agent's own runtime. Worktree isolation, audit logs, and visible terminal output are MVP safeguards. Strong command sandboxing is a later phase.

### Orchestrator Overreach

An LLM-assisted Orchestrator may try to make decisions. The platform state machine must enforce user decision gates for critical actions.

### Event Volume

Raw PTY output can be large. The system should keep raw logs available while projecting only useful messages into the main timeline.

### Adapter Ecosystem Scope

Supporting every mainstream agent deeply is not a first-release requirement. The MVP should prove the adapter model with a small number of reliable integrations.

## 17. Review Checklist

- The design is local-first and open-source-friendly.
- The MVP prioritizes persistent CLI agent sessions.
- The architecture is event-driven.
- The user-facing experience is group-chat oriented.
- Role cards and task templates are editable files.
- Orchestrator is pluggable, with a rule-plus-assistant default.
- Critical decisions remain with the user.
- Code tasks use worktree isolation.
- High-risk actions require approval where the platform can control or detect them.
- SQLite and readable files each have clear responsibilities.
- The first release avoids cloud SaaS, accounts, billing, and full sandboxing.
