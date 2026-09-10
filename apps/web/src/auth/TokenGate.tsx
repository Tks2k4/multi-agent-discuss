import { useState } from "react"
import { TOKEN_STORAGE_KEY } from "../api/client.js"

type TokenGateProps = {
  onAuthed: () => void
}

export function TokenGate({ onAuthed }: TokenGateProps) {
  const [token, setToken] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const value = token.trim()
    if (!value) return
    setBusy(true)
    setError(null)
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: value })
      })
      if (!res.ok) {
        setError("Token 无效，请检查终端启动日志中的链接。")
        return
      }
      sessionStorage.setItem(TOKEN_STORAGE_KEY, value)
      onAuthed()
    } catch {
      setError("无法连接本地服务，请确认后端已启动。")
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="token-gate">
      <form className="token-gate-card" onSubmit={submit}>
        <h1>Multi-Agent Workbench</h1>
        <p className="token-gate-hint">
          此服务受随机访问令牌保护。打开终端启动日志中打印的带 <code>?token=</code> 链接即可自动登录，
          或在这里粘贴令牌。
        </p>
        <label className="runtime-field">
          <span>Access token</span>
          <input
            type="password"
            value={token}
            onChange={event => setToken(event.target.value)}
            placeholder="paste the token from the terminal"
            autoFocus
          />
        </label>
        {error && <p className="diff-notice">{error}</p>}
        <button className="primary-button token-gate-submit" type="submit" disabled={busy || token.trim().length === 0}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </main>
  )
}
