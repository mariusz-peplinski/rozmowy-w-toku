export type AgentType = 'claude' | 'codex' | 'agy' | 'copilot' | 'kimi' | 'opencode'

/**
 * What an agent CLI is allowed to do while answering.
 * - none:  pure chat, no tools (cheapest, fastest).
 * - read:  read files in the workspace dir + web search; no writes, no arbitrary commands.
 * - write: full autonomy in the workspace dir (edits + commands). Dangerous by design.
 */
export type AccessLevel = 'none' | 'read' | 'write'

export type ChatId = string
export type ParticipantId = string
export type MessageId = string
export type IsoDateTime = string

export interface Participant {
  id: ParticipantId
  type: AgentType
  displayName: string
  /** Unique, mention-friendly identifier (derived from displayName). */
  handle: string
  colorHex: string
  persona: string
  /** CLI model override. Empty/undefined = the CLI's own default. */
  model?: string
  access: AccessLevel
  /** Overrides Chat.workspaceDir for this participant. */
  workspaceDir?: string
}

export interface Chat {
  id: ChatId
  title: string
  createdAt: IsoDateTime
  updatedAt: IsoDateTime
  context: string
  /** Default working directory for every participant with access !== 'none'. */
  workspaceDir?: string
  participants: Participant[]
}

export interface ChatIndexEntry {
  id: ChatId
  title: string
  createdAt: IsoDateTime
  updatedAt: IsoDateTime
}

export type MessageAuthorKind = 'user' | 'agent'
export type MessageTrigger = 'manual' | 'mention'

export interface MessageMeta {
  trigger: MessageTrigger
  triggeredByMessageId?: MessageId
  tagSessionIndex?: number
  provider?: AgentType
  model?: string
  /** Wall-clock duration of the CLI run, when known. */
  durationMs?: number
  /** Set when the run failed/timed out and `text` is an error message rather than a reply. */
  error?: boolean
}

export interface Message {
  id: MessageId
  ts: IsoDateTime
  authorKind: MessageAuthorKind
  authorId: 'user' | ParticipantId
  authorDisplayName: string
  text: string
  meta: MessageMeta
}

export type ParticipantInput = Omit<Participant, 'id' | 'handle'> & { id?: ParticipantId }

export interface CreateChatInput {
  title?: string
  context: string
  workspaceDir?: string
  participants: ParticipantInput[]
}

export interface UpdateChatInput {
  chatId: ChatId
  title: string
  context: string
  workspaceDir?: string
  participants: ParticipantInput[]
}

export interface ListMessagesInput {
  chatId: ChatId
  limit?: number
}

export interface AgentRunOptions {
  trigger?: MessageTrigger
  triggeredByMessageId?: MessageId
  tagSessionIndex?: number
}

export type AgentRunStatus = 'running' | 'finished' | 'error' | 'timeout' | 'cancelled'

export interface DebugRunLog {
  id: string
  chatId: ChatId
  participantId: ParticipantId
  participantDisplayName: string
  provider: AgentType
  trigger: MessageTrigger
  tagSessionIndex?: number

  status: AgentRunStatus
  tsStart: IsoDateTime
  tsEnd?: IsoDateTime

  command: string
  args: string[]
  cwd: string
  timeoutMs: number
  access: AccessLevel

  promptLength: number
  promptPreview: string

  stdout?: string
  stderr?: string
  exitCode?: number | null
  timedOut?: boolean
  error?: string
}

export interface MessageAppendedEvent {
  chatId: ChatId
  message: Message
}

export interface MentionStateEvent {
  chatId: ChatId
  mentionPaused: boolean
  pendingMentionParticipantIds: ParticipantId[]
}

export interface AgentRunStatusEvent {
  runId: string
  chatId: ChatId
  participantId: ParticipantId
  status: AgentRunStatus
  ts: IsoDateTime
}

/** Result of `providers:check`: which CLIs are actually on PATH. */
export type ProviderAvailability = Record<AgentType, { available: boolean; version?: string }>
