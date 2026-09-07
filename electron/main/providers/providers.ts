import type { AgentType, Participant } from '../../../shared/types'
import type { AgentPrompt } from '../agents/prompt'
import { joinPrompt } from '../agents/prompt'

export interface ProviderCommand {
  command: string
  args: string[]
  /** Prompt text piped to stdin (preferred: no OS argv limits, no shell quoting). */
  stdin?: string
  env?: NodeJS.ProcessEnv
  /** Turns raw stdout into the chat message. */
  parseOutput?: (stdout: string) => string
}

/** Providers that accept the prompt on stdin get a bigger transcript; argv-bound ones stay under Windows' 32k limit. */
export const TRANSCRIPT_BUDGET_CHARS: Record<AgentType, number> = {
  claude: 60_000,
  codex: 60_000,
  opencode: 60_000,
  kimi: 20_000,
  agy: 20_000,
  copilot: 20_000,
}

export const TIMEOUT_MS: Record<Participant['access'], number> = {
  none: 180_000,
  read: 420_000,
  write: 900_000,
}


export function buildProviderCommand(participant: Participant, prompt: AgentPrompt, cwd: string): ProviderCommand {
  const { type, access, model } = participant
  const full = joinPrompt(prompt)

  switch (type) {
    case 'claude': {
      // Docs: https://docs.anthropic.com/en/docs/claude-code/cli-reference
      // --setting-sources "" keeps the user's hooks/plugins/MCP servers out of these one-shot runs.
      const args = ['-p', '--output-format', 'text', '--no-session-persistence', '--setting-sources', '']
      if (model) args.push('--model', model)
      if (access === 'none') {
        // Replace the (large) coding system prompt entirely and disable tools: cheapest possible turn.
        args.push('--tools', '', '--system-prompt', prompt.system)
        return { command: 'claude', args, stdin: prompt.user }
      }
      args.push('--append-system-prompt', prompt.system)
      if (access === 'read') args.push('--permission-mode', 'plan', '--tools', 'Read,Glob,Grep,WebSearch,WebFetch')
      else args.push('--dangerously-skip-permissions')
      return { command: 'claude', args, stdin: prompt.user }
    }

    case 'codex': {
      // Docs: https://developers.openai.com/codex/cli — `exec` reads the prompt from stdin when given `-`.
      const args = ['exec', '--ephemeral', '--skip-git-repo-check', '--color', 'never', '-C', cwd]
      if (model) args.push('-m', model)
      // `--search` exists only on the interactive command; `exec` takes the config key instead.
      args.push('-s', access === 'write' ? 'workspace-write' : 'read-only')
      args.push('-c', access === 'none' ? 'web_search="disabled"' : 'web_search="live"')
      args.push('-')
      return { command: 'codex', args, stdin: full }
    }

    case 'agy': {
      // Antigravity CLI (`agy --help`). `--mode plan` writes "implementation plans" instead of answering and
      // `--sandbox` swaps cwd for a private scratch dir, so neither is used.
      const args = ['-p', full, '--output-format', 'text', '--disable-slash-commands']
      if (model) args.push('--model', model)
      if (access === 'write') args.push('--dangerously-skip-permissions')
      if (access !== 'none') args.push('--add-dir', cwd)
      return { command: 'agy', args }
    }

    case 'copilot': {
      // GitHub Copilot CLI (`copilot help permissions`). Tools that would prompt are denied instead.
      const args = ['-p', full, '-s', '--no-ask-user', '--no-auto-update']
      if (model) args.push('--model', model)
      if (access === 'write') args.push('--yolo')
      else if (access === 'read') args.push('--deny-tool', 'shell', '--deny-tool', 'write', '--allow-all-urls')
      else args.push('--deny-tool', 'shell', '--deny-tool', 'write', '--deny-tool', 'url')
      return { command: 'copilot', args }
    }

    case 'kimi': {
      // Kimi Code CLI: ignores stdin, so the prompt goes through argv. `--plan` cannot be combined with `-p`.
      const args = ['-p', full, '--output-format', 'text']
      if (model) args.push('-m', model)
      if (access === 'write') args.push('--auto')
      return { command: 'kimi', args, parseOutput: (out) => out.replace(/^\s*•\s?/, '') }
    }

    case 'opencode': {
      // OpenCode: `run` reads the message from stdin; the built-in "plan" agent is read-only.
      const args = ['run', '--dir', cwd]
      if (model) args.push('-m', model)
      if (access === 'write') args.push('--dangerously-skip-permissions')
      else args.push('--agent', 'plan')
      return { command: 'opencode', args, stdin: full }
    }
  }
}
