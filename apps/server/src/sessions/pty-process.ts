import * as pty from "node-pty"

export type PtyProcess = {
  write(input: string): void
  kill(): void
  onData(callback: (chunk: string) => void): void
  onExit(callback: (exit: { exitCode: number; signal?: number }) => void): void
}

export type PtyFactory = {
  spawn(command: string, args: string[], options: { cwd: string; env: NodeJS.ProcessEnv }): PtyProcess
}

export const nodePtyFactory: PtyFactory = {
  spawn(command, args, options) {
    const proc = pty.spawn(command, args, {
      name: "xterm-color",
      cols: 120,
      rows: 30,
      cwd: options.cwd,
      env: options.env
    })

    return {
      write: input => proc.write(input),
      kill: () => proc.kill(),
      onData: callback => {
        proc.onData(callback)
      },
      onExit: callback => {
        proc.onExit(callback)
      }
    }
  }
}
