export type CliPromptContext = {
  rolePrompt: string
  taskGoal: string
}

export function buildCliLaunchPrompt(adapterName: string, context: CliPromptContext): string {
  return [
    `You are ${adapterName} running as a local CLI agent in Multi Agent Workbench.`,
    "",
    "Role:",
    context.rolePrompt,
    "",
    `Task goal: ${context.taskGoal}`,
    "",
    "Coordination contract:",
    '- When speaking to the group chat, wrap public output in <agent-message intent="status">...</agent-message>.',
    "- Use intent values: status, question, proposal, result, blocker.",
    "- Keep private terminal details out of public messages unless they affect the task.",
    ""
  ].join("\n")
}
