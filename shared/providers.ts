import type { AccessLevel, AgentType } from './types'

export interface ProviderInfo {
  label: string
  /** Executable name looked up on PATH. */
  command: string
  /** Model suggestions shown in the UI. Free text is always allowed; empty = CLI default. */
  models: string[]
  /** Short note shown next to the model field. */
  modelHint: string
  /** Notes shown in the UI about what this CLI can do at each access level. */
  note?: string
}

export const PROVIDERS: Record<AgentType, ProviderInfo> = {
  claude: {
    label: 'Claude Code',
    command: 'claude',
    models: ['fable', 'opus', 'sonnet', 'haiku'],
    modelHint: 'alias (fable/opus/sonnet/haiku) or full model id',
    note: 'Web search + file reading in "read". Pure chat in "none" skips the coding system prompt (cheapest).',
  },
  codex: {
    label: 'Codex',
    command: 'codex',
    models: ['gpt-6-astra', 'gpt-5.6-luna', 'gpt-5.6-sol', 'gpt-5.6-terra', 'gpt-5.5', 'gpt-5.4-mini'],
    modelHint: 'model slug from ~/.codex/config.toml',
    note: 'Live web search is enabled in "read" and "write".',
  },
  agy: {
    label: 'Antigravity',
    command: 'agy',
    models: [
      'gemini-3.8-flash-high',
      'gemini-3.8-flash-medium',
      'gemini-3.8-flash-low',
      'gemini-3.1-pro-high',
      'gemini-3.1-pro-low',
      'claude-sonnet-4-6',
      'claude-opus-4-6-thinking',
      'gpt-oss-120b-medium',
    ],
    modelHint: 'id from `agy models`; empty = CLI default',
    note: 'Google Antigravity CLI (replaces Gemini CLI for personal Google accounts). Read-only tools in "read", auto-approve in "write".',
  },
  copilot: {
    label: 'GitHub Copilot',
    command: 'copilot',
    models: ['claude-sonnet-4.5', 'claude-opus-4.5', 'gpt-5.2-codex', 'gpt-5.2', 'gemini-3-pro-preview'],
    modelHint: 'see `copilot --help` for the current list',
    note: 'The CLI default model may be rejected by the server; pick one explicitly if runs fail.',
  },
  kimi: {
    label: 'Kimi Code',
    command: 'kimi',
    models: ['kimi-for-coding', 'kimi-for-coding-highspeed', 'k3', 'k3-256k'],
    modelHint: 'model alias from ~/.kimi/config.toml',
  },
  opencode: {
    label: 'OpenCode',
    command: 'opencode',
    models: [
      'opencode/deepseek-v4-pro',
      'opencode/gpt-6-astra',
      'opencode/claude-opus-5',
      'opencode/gemini-3.5-flash',
      'opencode/kimi-k3',
      'opencode/glm-5.3',
    ],
    modelHint: 'provider/model, see `opencode models`',
  },
}

export const AGENT_TYPES = Object.keys(PROVIDERS) as AgentType[]

export const ACCESS_LEVELS: Array<{ value: AccessLevel; label: string; description: string }> = [
  { value: 'none', label: 'Chat only', description: 'No tools. Fastest and cheapest.' },
  { value: 'read', label: 'Read + web', description: 'Reads files in the working directory and searches the web. No edits.' },
  { value: 'write', label: 'Full access', description: 'Edits files and runs commands in the working directory. Dangerous.' },
]
