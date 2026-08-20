import { createInterface } from "node:readline"

const baseUrl = (process.env.EDITOR_BRIDGE_URL ?? "").trim()
const apiKey = (process.env.EDITOR_BRIDGE_API_KEY ?? "").trim()
const model = (process.env.EDITOR_BRIDGE_MODEL ?? "").trim()

const messages = []
let buffer = []
let queue = Promise.resolve()

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
}

function apiUrl() {
  if (!baseUrl) throw new Error("EDITOR_BRIDGE_URL is not set")
  if (/\/chat\/completions$/.test(baseUrl)) return baseUrl
  return `${baseUrl.replace(/\/+$/, "")}/chat/completions`
}

async function callApi(prompt) {
  messages.push({ role: "user", content: prompt })

  const headers = { "Content-Type": "application/json" }
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`

  const body = { messages }
  if (model) body.model = model

  const response = await fetch(apiUrl(), {
    method: "POST",
    headers,
    body: JSON.stringify(body)
  })

  if (!response.ok) {
    const detail = await response.text().catch(() => "")
    throw new Error(`API error ${response.status}: ${detail.slice(0, 500)}`)
  }

  const data = await response.json()
  const content =
    data?.choices?.[0]?.message?.content ??
    data?.content ??
    data?.output_text ??
    data?.response ??
    ""

  messages.push({ role: "assistant", content })
  return content
}

function handlePrompt(prompt) {
  queue = queue.then(async () => {
    try {
      const content = await callApi(prompt)
      process.stdout.write(`<agent-message intent="status">${escapeXml(content)}</agent-message>\n`)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      process.stdout.write(`<agent-message intent="status">Error: ${escapeXml(message)}</agent-message>\n`)
    }
  })
}

const rl = createInterface({ input: process.stdin })

rl.on("line", line => {
  if (line.trim() === "__EDITOR_BRIDGE_END__") {
    const raw = buffer.join("\n")
    buffer = []
    let prompt = raw
    try {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed.content === "string") prompt = parsed.content
    } catch {
      // Not JSON-framed; use the raw buffered text as the prompt.
    }
    if (prompt.trim()) handlePrompt(prompt)
  } else {
    buffer.push(line)
  }
})

rl.on("close", () => {
  process.exit(0)
})
