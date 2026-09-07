import type {
  AgentRunOptions,
  AgentRunStatusEvent,
  Chat,
  ChatId,
  ChatIndexEntry,
  CreateChatInput,
  DebugRunLog,
  ListMessagesInput,
  MentionStateEvent,
  Message,
  MessageAppendedEvent,
  ProviderAvailability,
  UpdateChatInput,
} from './types'

export const IpcChannels = {
  ChatsList: 'chats:list',
  ChatsCreate: 'chats:create',
  ChatsGet: 'chats:get',
  ChatsUpdate: 'chats:update',
  ChatsDelete: 'chats:delete',
  MessagesList: 'messages:list',
  MessagesAppendUser: 'messages:appendUser',
  MessagesAppended: 'messages:appended',
  MessagesDelete: 'messages:delete',
  AgentsRun: 'agents:run',
  AgentsCancel: 'agents:cancel',
  AgentRunStatus: 'agents:runStatus',
  MentionsResume: 'mentions:resume',
  MentionState: 'mentions:state',
  DialogPickDirectory: 'dialog:pickDirectory',
  DebugRunsList: 'debug:runs:list',
  DebugRunsClear: 'debug:runs:clear',
  ProvidersCheck: 'providers:check',
} as const

export interface RendererApi {
  chats: {
    list(): Promise<ChatIndexEntry[]>
    create(input: CreateChatInput): Promise<Chat>
    get(chatId: ChatId): Promise<Chat>
    update(input: UpdateChatInput): Promise<Chat>
    delete(chatId: ChatId): Promise<void>
  }
  messages: {
    list(input: ListMessagesInput): Promise<Message[]>
    appendUser(chatId: ChatId, text: string): Promise<Message>
    delete(chatId: ChatId, messageId: string): Promise<void>
  }
  agents: {
    /** Starts the run and resolves with the agent's message once the CLI finishes. */
    run(chatId: ChatId, participantId: string, opts?: AgentRunOptions): Promise<Message>
    /** Kills every CLI process currently running for this chat (including mention fan-out). */
    cancel(chatId: ChatId): Promise<void>
  }
  mentions: {
    resume(chatId: ChatId): Promise<void>
  }
  dialog: {
    pickDirectory(): Promise<string | null>
  }
  debug: {
    listRuns(chatId: ChatId): Promise<DebugRunLog[]>
    clearRuns(chatId: ChatId): Promise<void>
  }
  providers: {
    check(): Promise<ProviderAvailability>
  }
  events: {
    onAgentRunStatus(cb: (evt: AgentRunStatusEvent) => void): () => void
    onMessageAppended(cb: (evt: MessageAppendedEvent) => void): () => void
    onMentionState(cb: (evt: MentionStateEvent) => void): () => void
  }
}
