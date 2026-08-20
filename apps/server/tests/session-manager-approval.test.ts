import { describe, expect, it, vi } from "vitest"
import { GenericPtyAdapter } from "../src/sessions/adapters/generic-pty-adapter"
import type { PtyFactory, PtyProcess } from "../src/sessions/pty-process"
import { SessionManager } from "../src/sessions/session-manager"

function fakePty(registerData: (callback: (chunk: string) => void) => void): PtyFactory & { writes: string[] } {
  const writes: string[] = []
  return {
    writes,
    spawn(): PtyProcess {
      return {
        write(input: string) {
          writes.push(input)
        },
        kill() {},
        onData(callback: (chunk: string) => void) {
          registerData(callback)
        },
        onExit() {}
      }
    }
  }
}

describe("SessionManager approval interception", () => {
  it("detects an approval prompt, requests approval, and sends the decision back to the PTY", async () => {
    let dataCallback: ((chunk: string) => void) | undefined
    const pty = fakePty(callback => {
      dataCallback = callback
    })
    const sessions = new SessionManager(pty)
    const requestApproval = vi.fn(() => "approval_1")

    const events = await sessions.start({
      taskRoomId: "task_1",
      agentId: "agent_1",
      adapter: new GenericPtyAdapter(),
      command: "fake",
      args: [],
      cwd: "E:/repo",
      initialPrompt: "start",
      requestApproval
    })

    const sessionId = events.find(event => event.type === "agent.started")?.payload.sessionId as string
    expect(typeof sessionId).toBe("string")

    dataCallback?.("Do you want to continue? [y/N]")

    expect(requestApproval).toHaveBeenCalledTimes(1)
    expect(requestApproval).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "CLI approval prompt detected",
        riskLevel: "high",
        approveInput: "y\r",
        rejectInput: "n\r"
      })
    )

    const decisionEvents = sessions.sendApprovalDecision(sessionId, "approval_1", "approve")
    expect(pty.writes.at(-1)).toBe("y\r")
    expect(decisionEvents.some(event => event.type === "message.user")).toBe(true)
  })

  it("ignores an approval decision for a mismatched approval id", async () => {
    let dataCallback: ((chunk: string) => void) | undefined
    const pty = fakePty(callback => {
      dataCallback = callback
    })
    const sessions = new SessionManager(pty)
    const events = await sessions.start({
      taskRoomId: "task_1",
      agentId: "agent_1",
      adapter: new GenericPtyAdapter(),
      command: "fake",
      args: [],
      cwd: "E:/repo",
      initialPrompt: "start",
      requestApproval: () => "approval_1"
    })

    const sessionId = events.find(event => event.type === "agent.started")?.payload.sessionId as string
    dataCallback?.("Allow? [y/N]")

    const result = sessions.sendApprovalDecision(sessionId, "approval_other", "approve")
    expect(result).toEqual([])
  })
})
