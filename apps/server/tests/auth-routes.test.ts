import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { buildApp } from "../src/app"

const dirs: string[] = []
const apps: Array<{ close(): Promise<void> }> = []

async function testApp(options: Parameters<typeof buildApp>[0] = {}) {
  const dir = mkdtempSync(join(tmpdir(), "maw-auth-"))
  dirs.push(dir)
  const app = await buildApp({ dbPath: join(dir, "app.db"), logger: false, workspaceRoot: dir, ...options })
  apps.push(app)
  return app
}

afterEach(async () => {
  for (const app of apps.splice(0)) await app.close()
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe("auth token protection", () => {
  it("rejects /api requests without a token and accepts a valid Bearer token", async () => {
    const app = await testApp({ authToken: "secret-token" })

    const unauthenticated = await app.inject({ method: "GET", url: "/api/task-rooms" })
    expect(unauthenticated.statusCode).toBe(401)

    const authenticated = await app.inject({
      method: "GET",
      url: "/api/task-rooms",
      headers: { authorization: "Bearer secret-token" }
    })
    expect(authenticated.statusCode).toBe(200)
  })

  it("rejects wrong tokens and leaves health/auth endpoints public", async () => {
    const app = await testApp({ authToken: "secret-token" })

    const wrong = await app.inject({
      method: "GET",
      url: "/api/task-rooms",
      headers: { authorization: "Bearer wrong-token" }
    })
    expect(wrong.statusCode).toBe(401)

    const health = await app.inject({ method: "GET", url: "/api/health" })
    expect(health.statusCode).toBe(200)

    const status = await app.inject({ method: "GET", url: "/api/auth/status" })
    expect(status.statusCode).toBe(200)
    expect(status.json()).toEqual({ authenticated: false })
  })

  it("supports login via POST /api/auth/login and then authenticates with the cookie", async () => {
    const app = await testApp({ authToken: "secret-token" })

    const login = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { token: "secret-token" }
    })
    expect(login.statusCode).toBe(200)
    const setCookie = login.headers["set-cookie"]
    expect(setCookie).toContain("maw_token=")

    const cookie = (setCookie as string).split(";")[0]
    const withCookie = await app.inject({ method: "GET", url: "/api/task-rooms", headers: { cookie } })
    expect(withCookie.statusCode).toBe(200)

    const badLogin = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { token: "nope" }
    })
    expect(badLogin.statusCode).toBe(401)
  })

  it("supports token-login via URL parameter", async () => {
    const app = await testApp({ authToken: "secret-token" })

    const login = await app.inject({ method: "GET", url: "/api/auth/token-login?token=secret-token" })
    expect(login.statusCode).toBe(200)
    expect(login.json()).toMatchObject({ ok: true, token: "secret-token" })

    const bad = await app.inject({ method: "GET", url: "/api/auth/token-login?token=bad" })
    expect(bad.statusCode).toBe(401)
  })

  it("protects the SSE event stream from unauthenticated clients", async () => {
    const app = await testApp({ authToken: "secret-token" })

    const noAuth = await app.inject({ method: "GET", url: "/events/task-rooms/room_1" })
    expect(noAuth.statusCode).toBe(401)

    // Authenticated SSE clients are let through (the hijacked stream stays open, so we only
    // assert the request reaches the handler without 401 by using the auth hook on a GET
    // through the same path protection).
    const withAuth = await app.inject({
      method: "GET",
      url: "/api/task-rooms",
      headers: { authorization: "Bearer secret-token" }
    })
    expect(withAuth.statusCode).toBe(200)
  })
})

describe("host allowlist (DNS-rebinding protection)", () => {
  it("rejects unknown Host headers by default", async () => {
    const app = await testApp({ authToken: "secret-token" })

    const evil = await app.inject({
      method: "GET",
      url: "/api/health",
      headers: { host: "evil.example.com" }
    })
    expect(evil.statusCode).toBe(403)

    const localhost = await app.inject({
      method: "GET",
      url: "/api/health",
      headers: { host: "localhost:3020" }
    })
    expect(localhost.statusCode).toBe(200)

    const loopback = await app.inject({
      method: "GET",
      url: "/api/health",
      headers: { host: "127.0.0.1:3020" }
    })
    expect(loopback.statusCode).toBe(200)
  })

  it("honors a custom allowlist", async () => {
    const app = await testApp({ authToken: "secret-token", allowedHosts: ["workbench.internal"] })

    const allowed = await app.inject({
      method: "GET",
      url: "/api/health",
      headers: { host: "workbench.internal:8080" }
    })
    expect(allowed.statusCode).toBe(200)

    const blocked = await app.inject({
      method: "GET",
      url: "/api/health",
      headers: { host: "127.0.0.1" }
    })
    expect(blocked.statusCode).toBe(403)
  })
})

describe("CORS whitelist", () => {
  it("reflects allowed origins and rejects others when configured", async () => {
    const app = await testApp({ authToken: "secret-token", corsOrigins: ["http://127.0.0.1:5173"] })

    const allowed = await app.inject({
      method: "OPTIONS",
      url: "/api/task-rooms",
      headers: {
        origin: "http://127.0.0.1:5173",
        "access-control-request-method": "GET"
      }
    })
    expect(allowed.headers["access-control-allow-origin"]).toBe("http://127.0.0.1:5173")

    const denied = await app.inject({
      method: "OPTIONS",
      url: "/api/task-rooms",
      headers: {
        origin: "http://evil.example.com",
        "access-control-request-method": "GET"
      }
    })
    expect(denied.headers["access-control-allow-origin"]).toBeUndefined()
  })
})
