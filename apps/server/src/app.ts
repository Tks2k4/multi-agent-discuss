import cors from "@fastify/cors"
import Fastify from "fastify"
import { mkdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { ApprovalService } from "./approvals/approval-service.js"
import { registerApprovalRoutes } from "./approvals/approval-routes.js"
import { ArtifactService } from "./artifacts/artifact-service.js"
import { openDatabase } from "./db/connection.js"
import { migrate } from "./db/migrations.js"
import { EventStore } from "./events/event-store.js"
import { AgentRegistry } from "./registry/agent-registry.js"
import type { CommandResolver } from "./registry/command-resolver.js"
import { RoleRegistry } from "./registry/role-registry.js"
import { TemplateRegistry } from "./registry/template-registry.js"
import { SseBroker } from "./realtime/sse-broker.js"
import { nodePtyFactory, type PtyFactory } from "./sessions/pty-process.js"
import { SessionManager } from "./sessions/session-manager.js"
import { TaskRoomService } from "./task-rooms/task-room-service.js"
import { registerTaskRoomRoutes } from "./task-rooms/task-room-routes.js"
import { WorktreeManager } from "./workspace/worktree-manager.js"

export type BuildAppOptions = {
  dbPath?: string
  logger?: boolean
  workspaceRoot?: string
  ptyFactory?: PtyFactory
  commandResolver?: CommandResolver
}

export async function buildApp(options: BuildAppOptions = {}) {
  const dbPath = options.dbPath ?? join(".multi-agent", "data", "app.db")
  mkdirSync(dirname(dbPath), { recursive: true })

  const db = openDatabase(dbPath)
  migrate(db)

  const app = Fastify({ logger: options.logger ?? true })
  await app.register(cors, { origin: true })

  const events = new EventStore(db)
  const taskRooms = new TaskRoomService(db, events)
  const recovered = taskRooms.recoverStaleSessions()
  if (recovered.length > 0) {
    app.log.info({ recovered: recovered.length }, "recovered stale agent sessions after restart")
  }
  const approvals = new ApprovalService(db)
  const sse = new SseBroker()
  const workspaceRoot = options.workspaceRoot ?? process.cwd()
  const artifacts = new ArtifactService(workspaceRoot)
  const roles = new RoleRegistry(workspaceRoot)
  const templates = new TemplateRegistry(workspaceRoot)
  const agents = new AgentRegistry({ commandResolver: options.commandResolver })
  const sessions = new SessionManager(options.ptyFactory ?? nodePtyFactory)
  const worktrees = new WorktreeManager(workspaceRoot)

  await registerTaskRoomRoutes(
    app,
    taskRooms,
    sse,
    roles,
    templates,
    artifacts,
    approvals,
    agents,
    sessions,
    worktrees
  )
  await registerApprovalRoutes(app, approvals, taskRooms, sse, worktrees, sessions)
  app.get("/api/health", async () => ({ status: "ok", uptime: process.uptime() }))
  app.addHook("onClose", async () => db.close())

  return app
}