import type { FastifyInstance } from "fastify"
import { AUTH_COOKIE_NAME, bearerToken, cookieValue, verifyToken } from "./auth.js"

export type AuthService = {
  token: string
  verify(provided: string | undefined): boolean
}

export function createAuthService(token: string): AuthService {
  return { token, verify: provided => verifyToken(provided, token) }
}

export function registerAuthRoutes(app: FastifyInstance, auth: AuthService): void {
  app.get("/api/auth/status", async request => {
    const token = bearerToken(request.headers.authorization) ?? cookieValue(request.headers.cookie, AUTH_COOKIE_NAME)
    return { authenticated: auth.verify(token) }
  })

  app.post<{ Body: { token?: string } }>("/api/auth/login", async (request, reply) => {
    const provided = typeof request.body?.token === "string" ? request.body.token.trim() : ""
    if (!auth.verify(provided)) {
      return reply.code(401).send({ error: "Invalid token" })
    }
    setAuthCookie(reply, auth.token)
    return { ok: true, token: auth.token }
  })

  app.get<{ Querystring: { token?: string } }>("/api/auth/token-login", async (request, reply) => {
    const provided = typeof request.query?.token === "string" ? request.query.token.trim() : ""
    if (!auth.verify(provided)) {
      return reply.code(401).send({ error: "Invalid token" })
    }
    setAuthCookie(reply, auth.token)
    return { ok: true, token: auth.token }
  })

  app.post("/api/auth/logout", async (_request, reply) => {
    reply.header("Set-Cookie", `${AUTH_COOKIE_NAME}=; Max-Age=0; Path=/; HttpOnly; SameSite=Strict`)
    return { ok: true }
  })
}

function setAuthCookie(reply: { header(name: string, value: string): void }, token: string): void {
  reply.header(
    "Set-Cookie",
    `${AUTH_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict`
  )
}
