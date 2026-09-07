import { useCallback, useEffect, useMemo, useState } from 'react'
import { Menu, MessageSquarePlus, Moon, Sun } from 'lucide-react'
import type { Chat, ChatId, ChatIndexEntry, Message } from '../shared/types'
import { ChatList } from './features/chats/ChatList'
import { ChatView } from './features/chats/ChatView'
import { ChatDialog } from './features/chats/ChatDialog'

type Theme = 'dark' | 'light'
type DialogMode = 'create' | 'edit' | null

const DRAWER_ID = 'app-drawer'

function getInitialTheme(): Theme {
  return localStorage.getItem('theme') === 'light' ? 'light' : 'dark'
}

function App() {
  const [chats, setChats] = useState<ChatIndexEntry[]>([])
  const [selectedChatId, setSelectedChatId] = useState<ChatId | null>(null)
  const [chat, setChat] = useState<Chat | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [dialog, setDialog] = useState<DialogMode>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [loadingChat, setLoadingChat] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [theme, setTheme] = useState<Theme>(getInitialTheme)

  const selectedIndexEntry = useMemo(
    () => chats.find((c) => c.id === selectedChatId) ?? null,
    [chats, selectedChatId],
  )

  const refreshChats = useCallback(async () => {
    setChats(await window.api.chats.list())
  }, [])

  const loadChat = useCallback(async (chatId: ChatId) => {
    setLoadingChat(true)
    setError(null)
    try {
      const [loadedChat, loadedMessages] = await Promise.all([
        window.api.chats.get(chatId),
        window.api.messages.list({ chatId, limit: 200 }),
      ])
      setChat(loadedChat)
      setMessages(loadedMessages)
      setSelectedChatId(chatId)
      setSidebarOpen(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoadingChat(false)
    }
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('theme', theme)
  }, [theme])

  useEffect(() => {
    // Reopen the chat from last time (or the most recent one) so the app starts where you left off.
    window.api.chats
      .list()
      .then((list) => {
        setChats(list)
        const last = localStorage.getItem('lastChatId')
        const initial = list.find((c) => c.id === last) ?? list[0]
        if (initial) return loadChat(initial.id)
      })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
  }, [loadChat])

  useEffect(() => {
    if (selectedChatId) localStorage.setItem('lastChatId', selectedChatId)
  }, [selectedChatId])

  async function onSavedChat(saved: Chat) {
    setDialog(null)
    setChat(saved)
    await refreshChats()
    if (saved.id !== selectedChatId) await loadChat(saved.id)
  }

  function onDeletedChat() {
    setSelectedChatId(null)
    setChat(null)
    setMessages([])
    refreshChats().catch(() => undefined)
  }

  const ThemeIcon = theme === 'dark' ? Sun : Moon
  const themeLabel = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'

  return (
    <div className="drawer lg:drawer-open">
      <input
        id={DRAWER_ID}
        type="checkbox"
        className="drawer-toggle"
        checked={sidebarOpen}
        onChange={(e) => setSidebarOpen(e.target.checked)}
      />

      <div className="drawer-content flex h-screen min-h-0 flex-col overflow-hidden">
        <div className="navbar sticky top-0 z-10 border-b border-base-300 bg-base-100">
          <div className="flex-none lg:hidden">
            <label htmlFor={DRAWER_ID} className="btn btn-ghost btn-square" aria-label="Open chats">
              <Menu className="h-5 w-5" />
            </label>
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate font-bold">{selectedIndexEntry?.title || 'Rozmowy w Toku'}</div>
            <div className="truncate text-xs opacity-70">Local, multi-agent group chats</div>
          </div>
          <div className="flex-none gap-2">
            <button className="btn btn-primary btn-sm" onClick={() => setDialog('create')}>
              <MessageSquarePlus className="h-4 w-4" />
              New chat
            </button>
            <button
              className="btn btn-ghost btn-square btn-sm"
              title={themeLabel}
              aria-label={themeLabel}
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            >
              <ThemeIcon className="h-5 w-5" />
            </button>
          </div>
        </div>

        <main className="min-h-0 flex-1 overflow-hidden">
          {error ? (
            <div className="p-4">
              <div className="alert alert-error">
                <div className="min-w-0">
                  <div className="font-semibold">Something went wrong</div>
                  <div className="whitespace-pre-wrap font-mono text-xs">{error}</div>
                </div>
                <button className="btn btn-ghost btn-sm" onClick={() => setError(null)}>
                  Dismiss
                </button>
              </div>
            </div>
          ) : (
            <ChatView
              indexEntry={selectedIndexEntry}
              chat={chat}
              messages={messages}
              loading={loadingChat}
              onRefresh={() => refreshChats().catch(() => undefined)}
              onMessagesChanged={setMessages}
              onOpenNewChat={() => setDialog('create')}
              onEditChat={() => setDialog('edit')}
              onDeleted={onDeletedChat}
            />
          )}
        </main>
      </div>

      <div className="drawer-side z-20">
        <label htmlFor={DRAWER_ID} aria-label="Close chats" className="drawer-overlay" />
        <aside className="flex min-h-full w-80 flex-col border-r border-base-300 bg-base-100">
          <div className="border-b border-base-300 p-4">
            <div className="font-bold">Chats</div>
            <div className="text-xs opacity-70">Pick one to continue</div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            <ChatList
              chats={chats}
              selectedChatId={selectedChatId}
              onSelect={(id) => loadChat(id).catch(() => undefined)}
            />
          </div>
        </aside>
      </div>

      {dialog === 'create' ? (
        <ChatDialog mode="create" onClose={() => setDialog(null)} onSaved={(saved) => void onSavedChat(saved)} />
      ) : null}

      {dialog === 'edit' && chat ? (
        <ChatDialog
          mode="edit"
          chat={chat}
          onClose={() => setDialog(null)}
          onSaved={(saved) => void onSavedChat(saved)}
        />
      ) : null}
    </div>
  )
}

export default App
