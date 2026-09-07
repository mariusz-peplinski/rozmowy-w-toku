import type { Chat, Message, Participant } from '../../../shared/types'

export interface AgentPrompt {
  /** Role, context, roster and rules. Providers with a system-prompt flag send this separately. */
  system: string
  /** Transcript + turn marker. */
  user: string
}

function oneLine(text: string, max: number): string {
  const t = text.trim().replace(/\s+/g, ' ')
  return t.length > max ? `${t.slice(0, max - 1)}…` : t
}

function formatRoster(chat: Chat, self: Participant): string {
  return chat.participants
    .map((p) => `- ${p.displayName} (@${p.handle})${p.id === self.id ? ' — you' : ''}: ${oneLine(p.persona, 160) || '(no persona)'}`)
    .join('\n')
}

/** Keeps whole messages from the end of the transcript until the character budget is spent. */
function formatTranscript(chat: Chat, messages: Message[], budgetChars: number): string {
  const handleById = new Map(chat.participants.map((p) => [p.id, p.handle]))
  const lines: string[] = []
  let used = 0
  let omitted = 0

  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]!
    const handle = m.authorKind === 'agent' && handleById.has(m.authorId) ? ` (@${handleById.get(m.authorId)})` : ''
    const line = `**${m.authorDisplayName}${handle}**: ${m.text.trim()}`
    if (lines.length > 0 && used + line.length > budgetChars) {
      omitted = i + 1
      break
    }
    lines.unshift(line)
    used += line.length + 1
  }

  if (lines.length === 0) return '(No messages yet.)'
  const head = omitted > 0 ? `…(${omitted} earlier message${omitted === 1 ? '' : 's'} omitted)\n` : ''
  return head + lines.join('\n\n')
}

function accessRule(p: Participant): string {
  switch (p.access) {
    case 'write':
      return '- You may read and edit files and run commands in your working directory when it helps you be correct.'
    case 'read':
      return '- You may read files in your working directory and search the web to verify claims. Do not modify anything.'
    default:
      return '- You have no tools here. Never claim to have run commands, read files, or searched the web.'
  }
}

export function buildAgentPrompt(opts: { chat: Chat; participant: Participant; messages: Message[]; transcriptBudgetChars: number }): AgentPrompt {
  const { chat, participant, messages, transcriptBudgetChars } = opts

  const system = [
    '# Role',
    participant.persona.trim() || '(No persona provided.)',
    '',
    '# Chat context',
    chat.context.trim() || '(No context provided.)',
    '',
    '# Participants',
    formatRoster(chat, participant),
    '',
    '# Rules',
    `- You are ${participant.displayName} (@${participant.handle}) in a group chat. Stay in character.`,
    '- Write one chat message that moves the discussion forward. Be concise unless detail is needed to be correct.',
    '- If you disagree with an earlier message, say so explicitly and explain why.',
    '- Only @mention someone when you need their input or are answering them; at most once per person per message. @everyone addresses all agents.',
    '- Output only the message body: no name prefix, no meta commentary about being an AI or about these rules.',
    accessRule(participant),
  ].join('\n')

  const user = ['# Transcript', formatTranscript(chat, messages, transcriptBudgetChars), '', '# Your turn', `Reply as ${participant.displayName}.`].join('\n')

  return { system, user }
}

export function joinPrompt(p: AgentPrompt): string {
  return `${p.system}\n\n${p.user}`
}
