import type { ChatId, Message, Participant, ParticipantId } from '../../../shared/types'
import type { ChatStore } from '../store/chatStore'
import { AgentService, TRANSCRIPT_MESSAGE_LIMIT } from '../agents/agentService'
import { extractMentionedParticipantIds } from './mentionParser'

/** Max mention-triggered rounds before pausing and asking the user to continue. */
export const MAX_MENTION_SESSIONS = 3

type Triggers = Map<ParticipantId, string>

/**
 * Turns @mentions into agent runs. Each round runs every mentioned agent in parallel against the same
 * transcript snapshot and appends replies as they arrive; replies that mention someone start the next round.
 */
export class MentionEngine {
  private readonly perChatQueue = new Map<ChatId, Promise<unknown>>()
  private readonly pendingByChat = new Map<ChatId, Triggers>()

  constructor(
    private readonly opts: {
      chatStore: ChatStore
      agentService: AgentService
      onMessageAppended: (chatId: ChatId, message: Message) => void
      onMentionState: (chatId: ChatId, paused: boolean, pendingParticipantIds: ParticipantId[]) => void
    },
  ) {}

  runFromTriggerMessage(chatId: ChatId, trigger: Message): Promise<void> {
    // Any new user/agent action supersedes a previously paused chain.
    this.pendingByChat.delete(chatId)
    this.opts.onMentionState(chatId, false, [])
    return this.enqueue(chatId, async () => {
      const chat = await this.opts.chatStore.getChat(chatId)
      await this.runSessions(chatId, chat.participants, this.triggersFrom(trigger, chat.participants))
    })
  }

  resume(chatId: ChatId): Promise<void> {
    return this.enqueue(chatId, async () => {
      const pending = this.pendingByChat.get(chatId)
      if (!pending?.size) return
      this.pendingByChat.delete(chatId)
      const chat = await this.opts.chatStore.getChat(chatId)
      await this.runSessions(chatId, chat.participants, pending)
    })
  }

  private triggersFrom(message: Message, participants: Participant[]): Triggers {
    const triggers: Triggers = new Map()
    for (const pid of extractMentionedParticipantIds(message.text, participants)) {
      if (message.authorKind === 'agent' && message.authorId === pid) continue // self-mentions never loop
      triggers.set(pid, message.id)
    }
    return triggers
  }

  private async runSessions(chatId: ChatId, participants: Participant[], initial: Triggers): Promise<void> {
    let triggers = initial
    for (let session = 1; session <= MAX_MENTION_SESSIONS && triggers.size > 0; session++) {
      const snapshot = await this.opts.chatStore.listMessages(chatId, TRANSCRIPT_MESSAGE_LIMIT)
      const next: Triggers = new Map()

      await Promise.all(
        [...triggers].map(async ([participantId, triggeredByMessageId]) => {
          const reply = await this.opts.agentService.buildAgentMessage({
            chatId,
            participantId,
            messagesSnapshot: snapshot,
            runOpts: { trigger: 'mention', triggeredByMessageId, tagSessionIndex: session },
          })
          await this.opts.chatStore.appendMessage(chatId, reply)
          this.opts.onMessageAppended(chatId, reply)
          if (reply.meta.error) return
          for (const [pid, mid] of this.triggersFrom(reply, participants)) if (!next.has(pid)) next.set(pid, mid)
        }),
      )
      triggers = next
    }

    const paused = triggers.size > 0
    if (paused) this.pendingByChat.set(chatId, triggers)
    this.opts.onMentionState(chatId, paused, [...triggers.keys()])
  }

  private enqueue(chatId: ChatId, fn: () => Promise<void>): Promise<void> {
    const prev = this.perChatQueue.get(chatId) ?? Promise.resolve()
    const next = prev.then(fn, fn)
    this.perChatQueue.set(chatId, next)
    next.finally(() => {
      if (this.perChatQueue.get(chatId) === next) this.perChatQueue.delete(chatId)
    }).catch(() => undefined)
    return next
  }
}
