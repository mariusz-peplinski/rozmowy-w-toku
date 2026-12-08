import { memo, useState } from 'react'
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

  const tools = (
    <span className="rw-msg__tools">
      <button type="button" className="mg-btn mg-btn--ghost mg-btn--xs" onClick={() => copy()} title="Copy raw markdown">
        {copied ? (
          <>
            <span className="mg-btn__glyph" aria-hidden="true">✓</span>Copied
          </>
        ) : (
          'Copy'
        )}
      </button>
      <button type="button" className="mg-btn mg-btn--danger mg-btn--xs" onClick={() => onDelete(message.id)} title="Delete message">
        <span className="mg-btn__glyph" aria-hidden="true">×</span>Delete
      </button>
    </span>
  )

  const body = (
    <div className="mg-prose mg-prose--dense">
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
              return <span className={c ? `mg-tag mg-tag--${c} rw-mention` : 'mg-tag rw-mention'}>{children}</span>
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
    return (
      <div className="mg-msg mg-msg--user rw-umsg">
        <div className="rw-umsg__head">
          {tools}
          <span className="mg-msg__label">
            {message.authorDisplayName} · <time dateTime={message.ts}>{when}</time>
          </span>
        </div>
        <div className="mg-msg__body rw-msg__md">{body}</div>
      </div>
    )
  }

  return (
    <article className="rw-msg">
      <header className="rw-msg__head">
        <span className={`${tone('mg-tag', color)} rw-msg__who`}>{message.authorDisplayName}</span>
        {failed ? (
          <span className="mg-status mg-status--error">
            <span className="mg-status__glyph" aria-hidden="true">×</span>Error
          </span>
        ) : null}
        <time className="rw-msg__meta" dateTime={message.ts}>
          {when}
        </time>
        {message.meta.model ? <span className="rw-msg__meta">{message.meta.model}</span> : null}
        {typeof message.meta.durationMs === 'number' ? (
          <span className="rw-msg__meta">{formatDuration(message.meta.durationMs)}</span>
        ) : null}
        {tools}
      </header>
      <div className="rw-msg__answer">{body}</div>
    </article>
  )
})
