import cors from "@fastify/cors"
import fastifyStatic from "@fastify/static"
import Fastify from "fastify"
import { existsSync, mkdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { ApprovalService } from "./approvals/approval-service.js"
import { registerApprovalRoutes } from "./approvals/approval-routes.js"
import { ArtifactService } from "./artifacts/artifact-service.js"
import { AUTH_COOKIE_NAME, bearerToken, cookieValue, hostnameOf } from "./auth/auth.js"
import { createAuthService, registerAuthRoutes } from "./auth/auth-routes.js"
import { openDatabase } from "./db/connection.js"
import { migrate } from "./db/migrations.js"
import { EventStore } from "./events/event-store.js"
import { OrchestratorEngine } from "./orchestrator/orchestrator-engine.js"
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

const DEFAULT_ALLOWED_HOSTS = ["127.0.0.1", "localhost", "::1"]

export type BuildAppOptions = {
  dbPath?: string
  logger?: boolean
  workspaceRoot?: string
  ptyFactory?: PtyFactory
  commandResolver?: CommandResolver
  /**
   * When set, the API requires this bearer token (Authorization header or
   * `maw_token` cookie) for all /api and /events routes, except auth and
   * health endpoints. Omit/null disables authentication (used by tests).
   */
  authToken?: string | null
  /** When non-empty, CORS is enabled for exactly these origins (e.g. the Vite dev server). */
  corsOrigins?: string[]
  /** Hostnames allowed to reach the server (DNS-rebinding protection). Defaults to loopback hosts. */
  allowedHosts?: string[]
  /** Directory containing the built web app to serve at /. When null, the API is served alone. */
  webDist?: string | null
}

export async function buildApp(options: BuildAppOptions = {}) {
  const workspaceRoot = options.workspaceRoot ?? process.cwd()
  const dbPath = options.dbPath ?? join(workspaceRoot, ".multi-agent", "data", "app.db")
  mkdirSync(dirname(dbPath), { recursive: true })

  const db = openDatabase(dbPath)
  migrate(db)

  const app = Fastify({ logger: options.logger ?? true })

  const allowedHosts = (options.allowedHosts ?? DEFAULT_ALLOWED_HOSTS).map(host => host.trim().toLowerCase())
  app.addHook("onRequest", async (request, reply) => {
    const host = hostnameOf(request.headers.host)
    if (!host || !allowedHosts.includes(host)) {
      return reply.code(403).send({ error: "Host not allowed" })
    }
  })

  if (options.corsOrigins && options.corsOrigins.length > 0) {
    await app.register(cors, { origin: options.corsOrigins })
  }

  if (options.authToken) {
    const auth = createAuthService(options.authToken)
    app.addHook("onRequest", async (request, reply) => {
      if (isPublicUrl(request.url)) return
      const token =
        bearerToken(request.headers.authorization) ?? cookieValue(request.headers.cookie, AUTH_COOKIE_NAME)
      if (!auth.verify(token)) {
        return reply.code(401).send({ error: "Unauthorized" })
      }
    })
    registerAuthRoutes(app, auth)
  } else if (app.log) {
    app.log.warn("auth token disabled — API has no authentication")
  }

  const events = new EventStore(db)
  const taskRooms = new TaskRoomService(db, events)
  const recovered = taskRooms.recoverStaleSessions()
  if (recovered.length > 0) {
    app.log.info({ recovered: recovered.length }, "recovered stale agent sessions after restart")
  }
  const approvals = new ApprovalService(db)
  const sse = new SseBroker()
  const artifacts = new ArtifactService(workspaceRoot)
  const roles = new RoleRegistry(workspaceRoot)
  const templates = new TemplateRegistry(workspaceRoot)
  const agents = new AgentRegistry({ commandResolver: options.commandResolver })
  const sessions = new SessionManager(options.ptyFactory ?? nodePtyFactory)
  const worktrees = new WorktreeManager(workspaceRoot)
  const orchestrator = new OrchestratorEngine()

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
    worktrees,
    orchestrator
  )
  await registerApprovalRoutes(app, approvals, taskRooms, sse, worktrees, sessions)
  app.get("/api/health", async () => ({ status: "ok", uptime: process.uptime() }))

  if (options.webDist) {
    if (existsSync(options.webDist)) {
      await app.register(fastifyStatic, { root: options.webDist })
      app.setNotFoundHandler((request, reply) => {
        if (request.url.startsWith("/api/") || request.url.startsWith("/events/")) {
          return reply.code(404).send({ error: "Not found" })
        }
        return reply.sendFile("index.html")
      })
    } else {
      app.log.warn({ path: options.webDist }, "web dist not found; serving API only")
    }
  }

  app.addHook("onClose", async () => db.close())

  return app
}

/** Routes that never require a token. Static assets and the SPA shell are public (no data). */
function isPublicUrl(url: string): boolean {
  const path = url.split("?")[0]
  if (path === "/api/health") return true
  if (path === "/api/auth/status" || path === "/api/auth/login" || path === "/api/auth/token-login" || path === "/api/auth/logout") {
    return true
  }
  return !path.startsWith("/api/") && !path.startsWith("/events/")
}
