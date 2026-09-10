import { fileURLToPath } from "node:url"
import { join, resolve } from "node:path"
import { buildApp } from "./app.js"
import { loadOrCreateToken } from "./auth/auth.js"

// Resolve the workspace root independently of the process cwd: npm workspace
// scripts (`npm start -w apps/server`) run with cwd=apps/server, so INIT_CWD
// (the directory npm was invoked from) is the reliable default.
const workspaceRoot = resolveWorkspaceRoot()
const webDist =
  process.env.MAW_WEB_DIST ?? fileURLToPath(new URL("../../web/dist", import.meta.url))
const authToken = loadOrCreateToken(
  join(workspaceRoot, ".multi-agent", "data", "server-token"),
  process.env.MAW_TOKEN
)
const corsOrigins = parseList(process.env.MAW_CORS_ORIGINS, process.env.NODE_ENV === "production" ? [] : ["http://127.0.0.1:5173"])
const allowedHosts = parseList(process.env.MAW_ALLOWED_HOSTS, ["127.0.0.1", "localhost", "::1"])
const port = Number(process.env.MAW_PORT ?? 3020)

const app = await buildApp({
  workspaceRoot,
  webDist,
  authToken,
  corsOrigins,
  allowedHosts
})

await app.listen({ host: "127.0.0.1", port })
app.log.info(`Workbench ready — open http://127.0.0.1:${port}/?token=${authToken}`)

function parseList(value: string | undefined, fallback: string[]): string[] {
  if (!value || value.trim().length === 0) return fallback
  return value
    .split(",")
    .map(part => part.trim())
    .filter(Boolean)
}

function resolveWorkspaceRoot(): string {
  if (process.env.MAW_WORKSPACE_ROOT) return resolve(process.env.MAW_WORKSPACE_ROOT)
  if (process.env.INIT_CWD) return resolve(process.env.INIT_CWD)
  return process.cwd()
}
