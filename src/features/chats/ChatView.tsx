import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Chat, ChatIndexEntry, Message, ParticipantId } from '../../../shared/types'
import { DebugPanel } from '../debug/DebugPanel'
import { MessageBubble } from './MessageBubble'
import { createMentionRemarkPlugin, findMentionQuery, withEveryone, type MentionQuery } from '../../lib/mentions'
import { tone } from '../../lib/palette'
import { Spinner } from '../../components/Spinner'
import { useModalDialog } from '../../components/useModalDialog'

interface MentionOption {
  id: string
  label: string
  insertText: string
}

const MENTION_LIST_ID = 'rw-mention-list'

/** Participant colour for a message author; '' (neutral) for the user. */
function participantColor(chat: Chat, authorId: ParticipantId | 'user'): string {
  if (authorId === 'user') return ''
  return chat.participants.find((p) => p.id === authorId)?.colorHex ?? ''
}

function mergeMessages(existing: Message[], incoming: Message[]): Message[] {
  if (incoming.length === 0) return existing
  const byId = new Map(existing.map((m) => [m.id, m]))
  for (const m of incoming) byId.set(m.id, m)
  return [...byId.values()].sort((a, b) => a.ts.localeCompare(b.ts))
}

function EmptyPlate(props: { onOpenNewChat: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (ref.current) window.Magik?.init(ref.current)
  }, [])
  return (
    <div className="mg-empty rw-empty" ref={ref}>
      <pre className="mg-ascii__art mg-empty__art" data-mg-ascii="plate" aria-hidden="true" />
      <h1 className="rw-empty__title">Pick a chat</h1>
      <p className="mg-empty__text">
        Choose a chat from the sidebar, or create a new one to start a multi-agent conversation.
      </p>
      <button type="button" className="mg-btn mg-btn--primary mg-btn--sm" onClick={props.onOpenNewChat}>
        <span className="mg-btn__glyph" aria-hidden="true">+</span>New chat
      </button>
    </div>
  )
}

function ConfirmDelete(props: { title: string; onClose: (confirmed: boolean) => void }) {
  const { ref } = useModalDialog((value) => props.onClose(value === 'confirm'))
  return (
    <dialog ref={ref} className="mg-dialog" aria-labelledby="rw-delete-title" aria-describedby="rw-delete-text">
      <form className="mg-dialog__body" method="dialog">
        <h2 className="mg-dialog__title" id="rw-delete-title">
          Delete “{props.title}”?
        </h2>
        <p className="mg-dialog__text" id="rw-delete-text">
          Delete this chat and all of its messages? This cannot be undone.
        </p>
        <div className="mg-dialog__footer">
          <button className="mg-btn mg-btn--secondary" type="submit" value="cancel" data-mg-autofocus>
            Cancel
          </button>
          <button className="mg-btn mg-btn--danger" type="submit" value="confirm">
            <span className="mg-btn__glyph" aria-hidden="true">×</span>Delete chat
          </button>
        </div>
      </form>
    </dialog>
  )
}

export function ChatView(props: {
  indexEntry: ChatIndexEntry | null
  chat: Chat | null
  messages: Message[]
  loading: boolean
  /** Opens the chat list; only shown while the window is too narrow for the sidebar. */
  navButton: ReactNode
  onRefresh: () => void
  onMessagesChanged: (messages: Message[]) => void
  onOpenNewChat: () => void
  onEditChat: () => void
  onDeleted: () => void
}) {
  const { indexEntry, chat, messages, loading, navButton, onMessagesChanged, onRefresh, onOpenNewChat, onEditChat, onDeleted } =
    props
  const [composeText, setComposeText] = useState('')
  const [sending, setSending] = useState(false)
  const [typingIds, setTypingIds] = useState<Set<string>>(() => new Set())
  const [debugOpen, setDebugOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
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
    const map = new Map<string, string | null>()
    map.set('@everyone', null)
    for (const p of participants) {
      if (p.handle.trim()) map.set(`@${p.handle.trim().toLowerCase()}`, p.colorHex)
      if (p.displayName.trim()) map.set(`@${p.displayName.trim().toLowerCase()}`, p.colorHex)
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
    setConfirmDelete(false)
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
    try {
      await window.api.chats.delete(chatId)
      onDeleted()
    } catch (e) {
      setActionError(e instanceof Error ? e.message : String(e))
    }
  }

  if (!chat) {
    return (
      <div className="rw-chat rw-chat--empty">
        <div className="rw-chat__nav">{navButton}</div>
        <EmptyPlate onOpenNewChat={onOpenNewChat} />
      </div>
    )
  }

  const running = typingIds.size > 0
  const title = indexEntry?.title || chat.title
  const mentionOpen = mentionQuery !== null && filteredMentionOptions.length > 0

  return (
    <div className={`rw-chat${debugOpen ? ' rw-chat--debug' : ''}`}>
      <header className="rw-chat__head">
        {navButton}
        <div className="rw-chat__titles">
          <h1 className="rw-chat__title">{title}</h1>
          <p className="rw-chat__context" title={context || undefined}>
            {context || 'No context set for this chat.'}
          </p>
          {chat.workspaceDir ? (
            <p className="rw-chat__dir" title={chat.workspaceDir}>
              {chat.workspaceDir}
            </p>
          ) : null}
        </div>
        <div className="rw-chat__actions">
          <button type="button" className="mg-btn mg-btn--secondary mg-btn--sm" onClick={onEditChat} title="Edit chat context and participants">
            Edit
          </button>
          <button
            type="button"
            className="mg-btn mg-btn--secondary mg-btn--sm"
            aria-pressed={debugOpen}
            onClick={() => setDebugOpen((v) => !v)}
            title="Show provider commands and outputs"
          >
            {debugOpen ? 'Hide debug' : 'Debug'}
          </button>
          <button type="button" className="mg-btn mg-btn--danger mg-btn--sm" onClick={() => setConfirmDelete(true)} title="Delete this chat">
            <span className="mg-btn__glyph" aria-hidden="true">×</span>Delete
          </button>
        </div>
      </header>

      {debugOpen ? <DebugPanel chatId={chat.id} /> : null}

      <div className="rw-thread" ref={timelineRef}>
        <div className="rw-thread__inner">
          {loading ? (
            <p className="rw-note">
              <Spinner className="rw-note__spin" />
              Loading…
            </p>
          ) : messages.length === 0 ? (
            <div className="mg-msg mg-msg--system">
              <p className="mg-msg__body">No messages yet. Say something to start.</p>
            </div>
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
            <p className="rw-note" aria-live="polite">
              <Spinner className="rw-note__spin" />
              {typingNames.join(', ')} {typingNames.length === 1 ? 'is' : 'are'} typing…
            </p>
          ) : null}
        </div>
      </div>

      <div className="rw-chat__foot">
        <div className="rw-compose">
          {actionError || mentionPaused ? (
            <div className="mg-alerts">
              {actionError ? (
                <div className="mg-alert mg-alert--error" role="alert">
                  <span className="mg-alert__glyph" aria-hidden="true">×</span>
                  <div className="mg-alert__body">
                    <pre className="rw-alert__detail">{actionError}</pre>
                  </div>
                  <div className="mg-alert__actions">
                    <button type="button" className="mg-btn mg-btn--ghost mg-btn--sm" onClick={() => setActionError(null)}>
                      Dismiss
                    </button>
                  </div>
                </div>
              ) : null}

              {mentionPaused ? (
                <div className="mg-alert mg-alert--warn" role="status">
                  <span className="mg-alert__glyph" aria-hidden="true">!</span>
                  <p className="mg-alert__body">
                    <span className="mg-alert__key">Auto replies paused</span>
                    Mention limit reached.
                  </p>
                  <div className="mg-alert__actions">
                    <button
                      type="button"
                      className="mg-btn mg-btn--secondary mg-btn--sm"
                      onClick={() => window.api.mentions.resume(chat.id).catch(() => undefined)}
                    >
                      Let them continue
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="rw-compose__field">
          {mentionOpen ? (
            <ul className="mg-menu__list mg-menu__list--up rw-mentions" id={MENTION_LIST_ID} role="listbox" aria-label="Mention">
              {filteredMentionOptions.map((option, i) => (
                <li
                  key={option.id}
                  id={`${MENTION_LIST_ID}-${i}`}
                  role="option"
                  // the option the arrow keys are on: highlighted (.is-active) and, as the combobox's
                  // current choice, selected (accent ^)
                  aria-selected={i === mentionIndex}
                  className={i === mentionIndex ? 'mg-menu__item is-active' : 'mg-menu__item'}
                  onMouseDown={(e) => {
                    e.preventDefault()
                    insertMention(option)
                  }}
                >
                  <span className="rw-mentions__label">{option.label}</span>
                </li>
              ))}
            </ul>
          ) : null}

          <form
            className="mg-composer"
            onSubmit={(e) => {
              e.preventDefault()
              send(composeText)
            }}
          >
            <textarea
              ref={textareaRef}
              className="mg-composer__input"
              rows={3}
              value={composeText}
              aria-label="Message"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={mentionOpen}
              aria-controls={mentionOpen ? MENTION_LIST_ID : undefined}
              aria-activedescendant={mentionOpen ? `${MENTION_LIST_ID}-${mentionIndex}` : undefined}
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
            <div className="mg-composer__bar">
              <div className="mg-composer__options" role="group" aria-label="Ask an agent to respond">
                {participants.map((p) => {
                  const isRunning = typingIds.has(p.id)
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`${tone('mg-chip', p.colorHex)} mg-chip--sm rw-roster__chip`}
                      disabled={isRunning}
                      title={`Ask ${p.displayName} to respond now`}
                      onClick={() => runAgent(p.id)}
                    >
                      {isRunning ? <Spinner className="rw-roster__spin" /> : <span className="mg-chip__tag" aria-hidden="true" />}
                      <span className="mg-chip__label">{p.displayName}</span>
                      {p.model ? <span className="mg-chip__meta">{p.model}</span> : null}
                      {p.access === 'write' ? (
                        <span className="mg-status mg-status--warn mg-status--plain rw-roster__access">
                          <span className="mg-status__glyph" aria-hidden="true">!</span>write
                        </span>
                      ) : p.access === 'read' ? (
                        <span className="rw-roster__access">read</span>
                      ) : null}
                    </button>
                  )
                })}

                {running ? (
                  <button
                    type="button"
                    className="mg-btn mg-btn--danger mg-btn--sm"
                    onClick={() => window.api.agents.cancel(chat.id).catch(() => undefined)}
                    title="Kill every running CLI in this chat"
                  >
                    <span className="mg-btn__glyph" aria-hidden="true">×</span>Stop
                  </button>
                ) : null}
              </div>
              <div className="rw-compose__send">
                <button
                  type="button"
                  className="mg-btn mg-btn--secondary mg-btn--sm"
                  disabled={!composeText.trim() || sending}
                  title="Send this message and ask every agent to reply"
                  onClick={() => send(withEveryone(composeText))}
                >
                  Ask everyone
                </button>
                <button type="submit" className="mg-btn mg-btn--primary mg-btn--sm" disabled={!composeText.trim() || sending}>
                  {sending ? 'Sending…' : 'Send'}
                  <kbd className="mg-kbd">Enter</kbd>
                </button>
              </div>
            </div>
          </form>
          </div>
        </div>
      </div>

      {confirmDelete ? (
        <ConfirmDelete
          title={title}
          onClose={(confirmed) => {
            setConfirmDelete(false)
            if (confirmed) void deleteChat()
          }}
        />
      ) : null}
    </div>
  )
}
