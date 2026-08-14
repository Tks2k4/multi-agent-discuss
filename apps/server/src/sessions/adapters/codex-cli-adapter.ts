import type { CliPromptContext } from "./cli-prompt.js"
import { buildCliLaunchPrompt } from "./cli-prompt.js"
import { GenericPtyAdapter } from "./generic-pty-adapter.js"

export class CodexCliAdapter extends GenericPtyAdapter {
  override id = "codex-cli"
  override displayName = "Codex CLI"
  override capabilities = {
    supportsInteractiveSession: true,
    supportsResume: false,
    supportsStructuredOutput: true,
    supportsFileEditing: true,
    supportsProjectWorkspace: true,
    supportsApprovalInterception: true
  }

  override buildInitialPrompt(context: CliPromptContext): string {
    return buildCliLaunchPrompt("Codex CLI", context)
  }
}