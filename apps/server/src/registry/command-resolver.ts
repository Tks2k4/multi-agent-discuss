import type { AgentStartCommand } from "@maw/shared/agents"
import { execFileSync } from "node:child_process"
import { platform } from "node:os"

export type CommandResolver = (candidates: string[]) => AgentStartCommand | undefined

export const nodeCommandResolver: CommandResolver = candidates => {
  for (const candidate of candidates) {
    const command = resolveCommand(candidate)
    if (command) return { command, args: [] }
  }
  return undefined
}

function resolveCommand(command: string): string | undefined {
  const executable = platform() === "win32" ? "where.exe" : "which"

  try {
    const output = execFileSync(executable, [command], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"]
    })
    return output
      .split(/\r?\n/)
      .map(line => line.trim())
      .find(Boolean)
  } catch {
    return undefined
  }
}
