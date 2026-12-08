import { useEffect, useRef } from 'react'
import type { ChatId, ChatIndexEntry } from '../../../shared/types'
import { formatRelative } from '../../lib/time'

export function ChatList(props: {
  chats: ChatIndexEntry[]
  selectedChatId: ChatId | null
  onSelect: (chatId: ChatId) => void
}) {
  const { chats, selectedChatId, onSelect } = props
  const navRef = useRef<HTMLElement>(null)

  // The sidebar's sliding indicator is set up by magik.js; this nav mounts after the script ran.
  useEffect(() => {
    if (navRef.current) window.Magik?.refresh(navRef.current)
  }, [chats.length])

  if (chats.length === 0) {
    return (
      <div className="rw-chatlist__empty">
        <p className="rw-chatlist__empty-title">No chats yet</p>
        <p className="mg-hint">Create a chat to start a multi-agent conversation.</p>
      </div>
    )
  }

  return (
    <nav className="mg-sidebar__nav rw-chatlist" aria-label="Chats" ref={navRef}>
      <ul className="mg-sidebar__list">
        {chats.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              className="mg-sidebar__link rw-chatlist__item"
              aria-current={selectedChatId === c.id ? 'page' : undefined}
              onClick={() => onSelect(c.id)}
              title={c.title}
            >
              <span className="rw-chatlist__title">{c.title}</span>
              <span className="rw-chatlist__when">{formatRelative(c.updatedAt)}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  )
}
