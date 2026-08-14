import { execFileSync } from "node:child_process"

export function git(args: string[], cwd: string): string {
  return execFileSync("git", args, { cwd, encoding: "utf8" })
}
