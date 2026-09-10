import { createHash, randomBytes, timingSafeEqual } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname } from "node:path"

export const AUTH_COOKIE_NAME = "maw_token"

export function generateToken(): string {
  return randomBytes(24).toString("hex")
}

/**
 * Loads the persisted token, or creates and persists a new one.
 * A token set via environment variable (MAW_TOKEN) always wins.
 * The token file lives under the gitignored runtime data dir.
 */
export function loadOrCreateToken(tokenPath: string, envToken?: string): string {
  const fromEnv = envToken?.trim()
  if (fromEnv) return fromEnv

  if (existsSync(tokenPath)) {
    const existing = readFileSync(tokenPath, "utf8").trim()
    if (existing.length > 0) return existing
  }

  const token = generateToken()
  mkdirSync(dirname(tokenPath), { recursive: true })
  writeFileSync(tokenPath, `${token}\n`, { encoding: "utf8", mode: 0o600 })
  return token
}

/** Constant-time token comparison (sha256 before comparing to equalize lengths). */
export function verifyToken(provided: string | undefined, expected: string): boolean {
  if (!provided || !expected) return false
  const a = createHash("sha256").update(provided).digest()
  const b = createHash("sha256").update(expected).digest()
  return timingSafeEqual(a, b)
}

export function bearerToken(authorizationHeader: string | undefined): string | undefined {
  if (!authorizationHeader) return undefined
  const match = /^Bearer\s+(.+)$/i.exec(authorizationHeader.trim())
  return match ? match[1].trim() : undefined
}

export function cookieValue(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) return undefined
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=")
    if (separator === -1) continue
    const key = part.slice(0, separator).trim()
    if (key === name) return part.slice(separator + 1).trim()
  }
  return undefined
}

/** Normalizes a Host header to its hostname (strips port, IPv6 brackets). */
export function hostnameOf(hostHeader: string | undefined): string | undefined {
  if (!hostHeader) return undefined
  const value = hostHeader.trim().toLowerCase()
  if (value.startsWith("[")) {
    const end = value.indexOf("]")
    return end === -1 ? value : value.slice(1, end)
  }
  return value.split(":")[0]
}
