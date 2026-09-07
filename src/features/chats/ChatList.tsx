import type { ChatId, ChatIndexEntry } from '../../../shared/types'
import { formatRelative } from '../../lib/time'

export function ChatList(props: {
  chats: ChatIndexEntry[]
  selectedChatId: ChatId | null
  onSelect: (chatId: ChatId) => void
}) {
  const { chats, selectedChatId, onSelect } = props

  if (chats.length === 0) {
    return (
      <div className="p-3">
        <div className="alert">
          <div>
            <div className="font-semibold">No chats yet</div>
            <div className="text-sm opacity-70">Create a chat to start a multi-agent conversation.</div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <ul className="space-y-2">
      {chats.map((c) => {
        const active = selectedChatId === c.id
        return (
          <li key={c.id} className="list-none">
            <button
              className={`w-full rounded-box border p-3 text-left transition-all hover:bg-base-200 hover:shadow ${
                active ? 'border-primary bg-primary/10 shadow' : 'border-base-300 bg-base-100'
              }`}
              onClick={() => onSelect(c.id)}
              title={c.title}
            >
              <div className="flex w-full min-w-0 items-center justify-between gap-2">
                <span className="min-w-0 flex-1 truncate font-medium">{c.title}</span>
                <span className="shrink-0 text-[11px] opacity-60">{formatRelative(c.updatedAt)}</span>
              </div>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
