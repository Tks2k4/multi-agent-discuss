import type { CliPromptContext } from "./cli-prompt.js"
import { buildCliLaunchPrompt } from "./cli-prompt.js"
import { GenericPtyAdapter } from "./generic-pty-adapter.js"

export class ClaudeCliAdapter extends GenericPtyAdapter {
  override id = "claude-cli"
  override displayName = "Claude Code"
  override capabilities = {
    supportsInteractiveSession: true,
    supportsResume: false,
    supportsStructuredOutput: true,
    supportsFileEditing: true,
    supportsProjectWorkspace: true,
    supportsApprovalInterception: true
  }

  override buildInitialPrompt(context: CliPromptContext): string {
    return buildCliLaunchPrompt("Claude Code", context)
  }
}
