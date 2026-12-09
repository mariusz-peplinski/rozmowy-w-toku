import { memo, useEffect, useRef, useState, type MouseEvent } from 'react'
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { Message } from '../../../shared/types'
import { MENTION_HREF_PREFIX, type createMentionRemarkPlugin } from '../../lib/mentions'
import { paletteFor, tone, type PaletteColor } from '../../lib/palette'
import { formatDuration } from '../../lib/time'

/** react-markdown drops unknown URL schemes, which turned every `mention:` link into a plain empty link. */
const keepMentions = (url: string) => (url.startsWith(MENTION_HREF_PREFIX) ? url : defaultUrlTransform(url))

export const MessageBubble = memo(function MessageBubble(props: {
  message: Message
  color: string
  mentionPlugin: ReturnType<typeof createMentionRemarkPlugin>
  /** @mention token (lower case) → participant colour; @everyone maps to null (neutral tag). */
  mentionColors: Map<string, string | null>
  onDelete: (messageId: string) => void
}) {
  const { message, color, mentionPlugin, mentionColors, onDelete } = props
  const [copied, setCopied] = useState(false)
  const isUser = message.authorKind === 'user'
  const failed = message.meta.error === true
  const when = new Date(message.ts).toLocaleString()

  async function copy() {
    try {
      await navigator.clipboard.writeText(message.text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      setCopied(false)
    }
  }

  // Delete asks once. The revealed tools appear over the end of the speaker line, so a pointer resting on
  // the meta to read it can end up on Delete: the first click only arms it ("Delete?"), a second, separate
  // click deletes. The second click of a double or triple click (selecting the meta's text) never counts.
  const [armed, setArmed] = useState(false)
  const disarmTimer = useRef<number>()
  useEffect(() => () => window.clearTimeout(disarmTimer.current), [])
  const disarm = () => {
    window.clearTimeout(disarmTimer.current)
    setArmed(false)
  }
  function onDeleteClick(e: MouseEvent<HTMLButtonElement>) {
    if (e.detail > 1) return
    if (!armed) {
      setArmed(true)
      window.clearTimeout(disarmTimer.current)
      disarmTimer.current = window.setTimeout(() => setArmed(false), 4000)
      return
    }
    disarm()
    onDelete(message.id)
  }

  // shown on hover and keyboard focus (always on touch screens), as before the restyle
  const tools = (
    <div className="mg-msg__actions mg-msg__actions--reveal">
      <button type="button" className="mg-btn mg-btn--ghost mg-btn--xs" onClick={() => copy()} title="Copy raw markdown">
        {copied ? (
          <>
            <span className="mg-btn__glyph" aria-hidden="true">✓</span>Copied
          </>
        ) : (
          'Copy'
        )}
      </button>
      <button
        type="button"
        className="mg-btn mg-btn--danger mg-btn--xs"
        onClick={onDeleteClick}
        onMouseLeave={armed ? disarm : undefined}
        onBlur={armed ? disarm : undefined}
        title={armed ? 'Click again to delete the message' : 'Delete message'}
      >
        <span className="mg-btn__glyph" aria-hidden="true">×</span>
        {armed ? 'Delete?' : 'Delete'}
      </button>
    </div>
  )

  // the message body is rendered Markdown: mg-prose on the body itself (no pre-wrap, normal wrapping)
  const body = (
    <div className="mg-msg__body mg-prose mg-prose--dense">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, mentionPlugin]}
        urlTransform={keepMentions}
        components={{
          a: ({ href, children }) => {
            if (href?.startsWith(MENTION_HREF_PREFIX)) {
              const text = (Array.isArray(children) ? children.join('') : String(children ?? '')).trim().toLowerCase()
              const fromHref = `@${href.slice(MENTION_HREF_PREFIX.length).trim().toLowerCase()}`
              const hex = mentionColors.get(text) ?? mentionColors.get(fromHref) ?? null
              const c: PaletteColor | null = hex ? paletteFor(hex) : null
              return <span className={c ? `mg-mention mg-tag mg-tag--inline mg-tag--${c}` : 'mg-mention mg-tag mg-tag--inline'}>{children}</span>
            }
            return (
              <a href={href} target="_blank" rel="noreferrer noopener">
                {children}
              </a>
            )
          },
          code: ({ className, children }) => <code className={className}>{children}</code>,
        }}
      >
        {message.text}
      </ReactMarkdown>
    </div>
  )

  if (isUser) {
    // the library puts the tools on the inner (left) side of the right-aligned speaker line
    return (
      <div className="mg-msg mg-msg--user">
        <header className="mg-msg__speaker">
          <span className="mg-msg__name">{message.authorDisplayName}</span>
          <time className="mg-msg__meta" dateTime={message.ts}>
            {when}
          </time>
          {tools}
        </header>
        {body}
      </div>
    )
  }

  // one meta run, so a narrow thread cuts it from the end (duration, then model) and keeps the time;
  // the title keeps the cut part reachable by mouse
  const meta = [message.meta.model, typeof message.meta.durationMs === 'number' ? formatDuration(message.meta.durationMs) : null]
    .filter(Boolean)
    .map((part) => ` · ${part}`)
    .join('')

  return (
    <article className="mg-msg mg-msg--agent">
      <header className="mg-msg__speaker">
        <span className={`mg-msg__name ${tone('mg-tag', color)} mg-tag--inline`}>{message.authorDisplayName}</span>
        {failed ? (
          <span className="mg-status mg-status--error">
            <span className="mg-status__glyph" aria-hidden="true">×</span>Error
          </span>
        ) : null}
        <span className="mg-msg__meta" title={when + meta}>
          <time dateTime={message.ts}>{when}</time>
          {meta}
        </span>
        {tools}
      </header>
      {body}
    </article>
  )
})
