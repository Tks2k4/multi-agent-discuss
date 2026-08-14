import { randomBytes } from "node:crypto"

export function createId(prefix: string): string {
  const suffix = randomBytes(5).toString("hex")
  return `${prefix}_${suffix}`
}
