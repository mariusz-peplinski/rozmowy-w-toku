import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Bug, MessageSquarePlus, Pencil, Send, Square, Trash2, Users } from 'lucide-react'
import type { Chat, ChatIndexEntry, Message, ParticipantId } from '../../../shared/types'
import { DebugPanel } from '../debug/DebugPanel'
import { MessageBubble } from './MessageBubble'
import { createMentionRemarkPlugin, findMentionQuery, withEveryone, type MentionQuery } from '../../lib/mentions'

interface MentionOption {
  id: string
  label: string
  insertText: string
}

function participantColor(chat: Chat, authorId: ParticipantId | 'user'): string {
  if (authorId === 'user') return '#d9dde3'
  return chat.participants.find((p) => p.id === authorId)?.colorHex || '#888888'
}

function mergeMessages(existing: Message[], incoming: Message[]): Message[] {
  if (incoming.length === 0) return existing
  const byId = new Map(existing.map((m) => [m.id, m]))
  for (const m of incoming) byId.set(m.id, m)
  return [...byId.values()].sort((a, b) => a.ts.localeCompare(b.ts))
}

export function ChatView(props: {
  indexEntry: ChatIndexEntry | null
  chat: Chat | null
  messages: Message[]
  loading: boolean
  onRefresh: () => void
  onMessagesChanged: (messages: Message[]) => void
  onOpenNewChat: () => void
  onEditChat: () => void
  onDeleted: () => void
}) {
  const { indexEntry, chat, messages, loading, onMessagesChanged, onRefresh, onOpenNewChat, onEditChat, onDeleted } =
    props
  const [composeText, setComposeText] = useState('')
  const [sending, setSending] = useState(false)
  const [typingIds, setTypingIds] = useState<Set<string>>(() => new Set())
  const [debugOpen, setDebugOpen] = useState(false)
  const [mentionPaused, setMentionPaused] = useState(false)
  const [mentionQuery, setMentionQuery] = useState<MentionQuery | null>(null)
  const [mentionIndex, setMentionIndex] = useState(0)
  const [actionError, setActionError] = useState<string | null>(null)
  const timelineRef = useRef<HTMLDivElement | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const typingCountsRef = useRef<Map<string, number>>(new Map())
  const messagesRef = useRef<Message[]>(messages)
  const onMessagesChangedRef = useRef(onMessagesChanged)
  const onRefreshRef = useRef(onRefresh)

  const chatId = chat?.id ?? null
  const participants = useMemo(() => chat?.participants ?? [], [chat])
  const context = chat?.context?.trim() ?? ''

  const mentionOptions = useMemo<MentionOption[]>(
    () => [
      { id: '__everyone__', label: 'everyone (all agents)', insertText: '@everyone' },
      ...participants.map((p) => ({
        id: p.id,
        label: `${p.displayName} (@${p.handle})`,
        insertText: `@${p.handle}`,
      })),
    ],
    [participants],
  )

  const mentionTokens = useMemo(() => {
    const unique = new Set<string>(['@everyone'])
    for (const p of participants) {
      if (p.handle.trim()) unique.add(`@${p.handle}`)
      if (p.displayName.trim()) unique.add(`@${p.displayName.trim()}`)
    }
    return [...unique].sort((a, b) => b.length - a.length)
  }, [participants])

  const mentionColors = useMemo(() => {
    const map = new Map<string, string>()
    map.set('@everyone', '#f59e0b')
    for (const p of participants) {
      const color = p.colorHex || '#f59e0b'
      if (p.handle.trim()) map.set(`@${p.handle.trim().toLowerCase()}`, color)
      if (p.displayName.trim()) map.set(`@${p.displayName.trim().toLowerCase()}`, color)
    }
    return map
  }, [participants])

  const mentionPlugin = useMemo(() => createMentionRemarkPlugin(mentionTokens), [mentionTokens])

  const filteredMentionOptions = useMemo(() => {
    if (!mentionQuery) return []
    const q = mentionQuery.query.toLowerCase()
    return mentionOptions
      .filter((o) => o.insertText.toLowerCase().includes(q) || o.label.toLowerCase().includes(q))
      .slice(0, 8)
  }, [mentionOptions, mentionQuery])

  const typingNames = useMemo(
    () => participants.filter((p) => typingIds.has(p.id)).map((p) => p.displayName),
    [participants, typingIds],
  )

  useEffect(() => {
    messagesRef.current = messages
  }, [messages])

  useEffect(() => {
    onMessagesChangedRef.current = onMessagesChanged
  }, [onMessagesChanged])

  useEffect(() => {
    onRefreshRef.current = onRefresh
  }, [onRefresh])

  useEffect(() => {
    setMentionPaused(false)
    setMentionQuery(null)
    setMentionIndex(0)
    setActionError(null)
    typingCountsRef.current.clear()
    setTypingIds(new Set())
  }, [chatId])

  useEffect(() => {
    if (!chatId) return
    const off = window.api.events.onAgentRunStatus((evt) => {
      if (evt.chatId !== chatId) return
      const counts = typingCountsRef.current
      const current = counts.get(evt.participantId) ?? 0
      counts.set(evt.participantId, evt.status === 'running' ? current + 1 : Math.max(0, current - 1))
      setTypingIds(new Set([...counts.entries()].filter(([, c]) => c > 0).map(([id]) => id)))
    })
    return off
  }, [chatId])

  useEffect(() => {
    if (!chatId) return
    const offMessage = window.api.events.onMessageAppended((evt) => {
      if (evt.chatId !== chatId) return
      const updated = mergeMessages(messagesRef.current, [evt.message])
      messagesRef.current = updated
      onMessagesChangedRef.current(updated)
      onRefreshRef.current()
    })
    const offMentionState = window.api.events.onMentionState((evt) => {
      if (evt.chatId !== chatId) return
      setMentionPaused(evt.mentionPaused)
    })
    return () => {
      offMessage()
      offMentionState()
    }
  }, [chatId])

  useEffect(() => {
    queueMicrotask(() => {
      const el = timelineRef.current
      if (!el) return
      el.scrollTop = el.scrollHeight
    })
  }, [messages.length, loading, chatId, typingIds.size])

  const handleDeleteMessage = useCallback(
    (messageId: string) => {
      if (!chatId) return
      window.api.messages
        .delete(chatId, messageId)
        .then(() => window.api.messages.list({ chatId, limit: 200 }))
        .then((updated) => {
          messagesRef.current = updated
          onMessagesChangedRef.current(updated)
          onRefreshRef.current()
        })
        .catch((e) => setActionError(e instanceof Error ? e.message : String(e)))
    },
    [chatId],
  )

  function applyIncoming(incoming: Message[]): void {
    const updated = mergeMessages(messagesRef.current, incoming)
    messagesRef.current = updated
    onMessagesChangedRef.current(updated)
  }

  function insertMention(option: MentionOption): void {
    if (!mentionQuery) return
    const withSpace = `${option.insertText} `
    const next = `${composeText.slice(0, mentionQuery.start)}${withSpace}${composeText.slice(mentionQuery.end)}`
    const caret = mentionQuery.start + withSpace.length
    setComposeText(next)
    setMentionQuery(null)
    setMentionIndex(0)
    queueMicrotask(() => {
      const el = textareaRef.current
      if (!el) return
      el.focus()
      el.setSelectionRange(caret, caret)
    })
  }

  async function send(raw: string) {
    const text = raw.trim()
    if (!chatId || !text) return
    setSending(true)
    setActionError(null)
    setComposeText('')
    setMentionQuery(null)
    setMentionIndex(0)
    try {
      const message = await window.api.messages.appendUser(chatId, text)
      applyIncoming([message])
      onRefreshRef.current()
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e))
    } finally {
      setSending(false)
    }
  }

  async function runAgent(participantId: string) {
    if (!chatId) return
    setActionError(null)
    const counts = typingCountsRef.current
    counts.set(participantId, (counts.get(participantId) ?? 0) + 1)
    setTypingIds(new Set([...counts.entries()].filter(([, c]) => c > 0).map(([id]) => id)))
    try {
      const message = await window.api.agents.run(chatId, participantId, { trigger: 'manual' })
      applyIncoming([message])
      onRefreshRef.current()
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e))
    } finally {
      counts.set(participantId, Math.max(0, (counts.get(participantId) ?? 1) - 1))
      setTypingIds(new Set([...counts.entries()].filter(([, c]) => c > 0).map(([id]) => id)))
    }
  }

  async function deleteChat() {
    if (!chatId) return
    if (!window.confirm('Delete this chat and all of its messages? This cannot be undone.')) return
    try {
      await window.api.chats.delete(chatId)
      onDeleted()
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e))
    }
  }

  if (!chat) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="max-w-md space-y-3 text-center">
          <div className="text-xl font-bold">Pick a chat</div>
          <div className="text-sm opacity-70">
            Choose a chat from the sidebar, or create a new one to start a multi-agent conversation.
          </div>
          <button className="btn btn-primary btn-sm" onClick={onOpenNewChat}>
            <MessageSquarePlus className="h-4 w-4" />
            New chat
          </button>
        </div>
      </div>
    )
  }

  const running = typingIds.size > 0

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="sticky top-0 z-10 border-b border-base-300 bg-base-100 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold">{indexEntry?.title || chat.title}</h1>
            <div className="mt-1 truncate text-sm opacity-70" title={context || undefined}>
              {context || 'No context set for this chat.'}
            </div>
            {chat.workspaceDir ? (
              <div className="mt-1 truncate font-mono text-xs opacity-60" title={chat.workspaceDir}>
                {chat.workspaceDir}
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button className="btn btn-outline btn-sm" onClick={onEditChat} title="Edit chat context and participants">
              <Pencil className="h-4 w-4" />
              Edit
            </button>
            <button
              className="btn btn-outline btn-sm"
              onClick={() => setDebugOpen((v) => !v)}
              title="Show provider commands and outputs"
            >
              <Bug className="h-4 w-4" />
              {debugOpen ? 'Hide debug' : 'Debug'}
            </button>
            <button className="btn btn-ghost btn-sm text-error" onClick={() => deleteChat()} title="Delete this chat">
              <Trash2 className="h-4 w-4" />
              Delete
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {participants.map((p) => {
            const isRunning = typingIds.has(p.id)
            return (
              <button
                key={p.id}
                className="btn btn-outline btn-sm min-w-0"
                disabled={isRunning}
                title={`Ask ${p.displayName} to respond now`}
                onClick={() => runAgent(p.id)}
              >
                {isRunning ? (
                  <span className="loading loading-spinner loading-xs" />
                ) : (
                  <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: p.colorHex }} />
                )}
                <span className="max-w-56 truncate">{p.displayName}</span>
                {p.model ? <span className="badge badge-ghost badge-xs font-mono">{p.model}</span> : null}
                {p.access !== 'none' ? (
                  <span className={`badge badge-xs ${p.access === 'write' ? 'badge-warning' : 'badge-info'}`}>
                    {p.access}
                  </span>
                ) : null}
              </button>
            )
          })}

          {running ? (
            <button
              className="btn btn-error btn-sm"
              onClick={() => window.api.agents.cancel(chat.id).catch(() => undefined)}
              title="Kill every running CLI in this chat"
            >
              <Square className="h-4 w-4" />
              Stop
            </button>
          ) : null}
        </div>
      </header>

      <DebugPanel chatId={chat.id} open={debugOpen} />

      <div className="min-h-0 flex-1 space-y-4 overflow-auto bg-base-200 p-4" ref={timelineRef}>
        {loading ? (
          <div className="flex items-center gap-2 opacity-70">
            <span className="loading loading-spinner loading-sm" aria-hidden="true" />
            <span className="text-sm">Loading…</span>
          </div>
        ) : messages.length === 0 ? (
          <div className="text-sm opacity-70">No messages yet. Say something to start.</div>
        ) : null}

        {messages.map((m) => (
          <MessageBubble
            key={m.id}
            message={m}
            color={participantColor(chat, m.authorId)}
            mentionPlugin={mentionPlugin}
            mentionColors={mentionColors}
            onDelete={handleDeleteMessage}
          />
        ))}

        {typingNames.length > 0 ? (
          <div className="flex items-center gap-2 opacity-70">
            <span className="loading loading-dots loading-sm" aria-hidden="true" />
            <span className="text-sm">
              {typingNames.join(', ')} {typingNames.length === 1 ? 'is' : 'are'} typing…
            </span>
          </div>
        ) : null}
      </div>

      <div className="border-t border-base-300 bg-base-100 p-4">
        <div className="space-y-3">
          {actionError ? (
            <div className="alert alert-error">
              <div className="min-w-0">
                <div className="whitespace-pre-wrap font-mono text-xs">{actionError}</div>
              </div>
              <button className="btn btn-ghost btn-xs" onClick={() => setActionError(null)}>
                Dismiss
              </button>
            </div>
          ) : null}

          {mentionPaused ? (
            <div className="alert alert-warning">
              <div>
                <div className="font-semibold">Auto replies paused</div>
                <div className="text-sm">Mention limit reached.</div>
              </div>
              <button
                className="btn btn-outline btn-sm"
                onClick={() => window.api.mentions.resume(chat.id).catch(() => undefined)}
              >
                Let them continue
              </button>
            </div>
          ) : null}

          {mentionQuery && filteredMentionOptions.length > 0 ? (
            <div className="w-full rounded-box border border-base-300 bg-base-100 p-1 shadow">
              <ul className="menu menu-md max-h-56 w-full overflow-auto">
                {filteredMentionOptions.map((option, i) => (
                  <li key={option.id}>
                    <button
                      className={i === mentionIndex ? 'menu-active font-semibold' : undefined}
                      onMouseDown={(e) => {
                        e.preventDefault()
                        insertMention(option)
                      }}
                    >
                      {option.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto] sm:items-end">
            <textarea
              ref={textareaRef}
              className="textarea h-24 min-h-24 w-full resize-none"
              value={composeText}
              placeholder="Message as you… (Shift+Enter for a new line)"
              onChange={(e) => {
                const next = e.target.value
                setComposeText(next)
                setMentionQuery(findMentionQuery(next, e.target.selectionStart ?? next.length))
                setMentionIndex(0)
              }}
              onKeyDown={(e) => {
                if (mentionQuery && filteredMentionOptions.length > 0) {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault()
                    setMentionIndex((prev) => (prev + 1) % filteredMentionOptions.length)
                    return
                  }
                  if (e.key === 'ArrowUp') {
                    e.preventDefault()
                    setMentionIndex((prev) => (prev - 1 + filteredMentionOptions.length) % filteredMentionOptions.length)
                    return
                  }
                  if (e.key === 'Enter' || e.key === 'Tab') {
                    e.preventDefault()
                    insertMention(filteredMentionOptions[mentionIndex]!)
                    return
                  }
                  if (e.key === 'Escape') {
                    e.preventDefault()
                    setMentionQuery(null)
                    return
                  }
                }

                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  send(composeText)
                }
              }}
            />
            <div className="flex gap-2 sm:flex-col">
              <button
                className="btn btn-primary"
                disabled={!composeText.trim() || sending}
                onClick={() => send(composeText)}
              >
                <Send className="h-4 w-4" />
                {sending ? 'Sending…' : 'Send'}
              </button>
              <button
                className="btn btn-outline"
                disabled={!composeText.trim() || sending}
                title="Send this message and ask every agent to reply"
                onClick={() => send(withEveryone(composeText))}
              >
                <Users className="h-4 w-4" />
                Ask everyone
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
