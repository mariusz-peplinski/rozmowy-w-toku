import { memo, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Check, Copy, Trash2 } from 'lucide-react'
import type { Message } from '../../../shared/types'
import { MENTION_HREF_PREFIX, type createMentionRemarkPlugin } from '../../lib/mentions'
import { formatDuration } from '../../lib/time'

const FALLBACK_MENTION_COLOR = '#f59e0b'

export const MessageBubble = memo(function MessageBubble(props: {
  message: Message
  color: string
  mentionPlugin: ReturnType<typeof createMentionRemarkPlugin>
  mentionColors: Map<string, string>
  onDelete: (messageId: string) => void
}) {
  const { message, color, mentionPlugin, mentionColors, onDelete } = props
  const [copied, setCopied] = useState(false)
  const isUser = message.authorKind === 'user'
  const failed = message.meta.error === true

  async function copy() {
    try {
      await navigator.clipboard.writeText(message.text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      setCopied(false)
    }
  }

  const bubbleClass = isUser
    ? 'chat-bubble chat-bubble-primary'
    : failed
      ? 'chat-bubble border border-l-4 border-error bg-error/10 text-base-content'
      : 'chat-bubble border border-base-300 border-l-4 bg-base-100 text-base-content'

  return (
    <div className={`chat group ${isUser ? 'chat-end' : 'chat-start'}`}>
      <div className="chat-header flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
          <span className="font-semibold">{message.authorDisplayName}</span>
        </span>
        <time className="text-[11px] opacity-60">{new Date(message.ts).toLocaleString()}</time>
        {!isUser && message.meta.model ? (
          <span className="badge badge-ghost badge-xs font-mono">{message.meta.model}</span>
        ) : null}
        {!isUser && typeof message.meta.durationMs === 'number' ? (
          <span className="text-[11px] opacity-60">{formatDuration(message.meta.durationMs)}</span>
        ) : null}
        <span className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
          <button className="btn btn-ghost btn-xs" onClick={() => copy()} title="Copy raw markdown">
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button className="btn btn-ghost btn-xs" onClick={() => onDelete(message.id)} title="Delete message">
            <Trash2 className="h-3 w-3" />
            Delete
          </button>
        </span>
      </div>

      <div className={bubbleClass} style={isUser ? undefined : { borderLeftColor: failed ? undefined : color }}>
        <div className="markdownBody">
          <ReactMarkdown
            remarkPlugins={[remarkGfm, mentionPlugin]}
            components={{
              a: ({ href, children }) => {
                if (href?.startsWith(MENTION_HREF_PREFIX)) {
                  const text = (Array.isArray(children) ? children.join('') : String(children ?? '')).trim()
                  const fromHref = `@${href.slice(MENTION_HREF_PREFIX.length).trim().toLowerCase()}`
                  const mentionColor =
                    mentionColors.get(text.toLowerCase()) ?? mentionColors.get(fromHref) ?? FALLBACK_MENTION_COLOR
                  return (
                    <span
                      className="rounded px-1 font-bold"
                      style={{ color: mentionColor, backgroundColor: `${mentionColor}1f` }}
                    >
                      {children}
                    </span>
                  )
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
      </div>
    </div>
  )
})
