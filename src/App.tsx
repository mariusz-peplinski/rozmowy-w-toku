import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Chat, ChatId, ChatIndexEntry, Message } from '../shared/types'
import { ChatList } from './features/chats/ChatList'
import { ChatView } from './features/chats/ChatView'
import { ChatDialog } from './features/chats/ChatDialog'

type Theme = 'dark' | 'light'
type DialogMode = 'create' | 'edit' | null

function currentTheme(): Theme {
  return window.Magik?.theme.get().theme ?? (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark')
}

function setTheme(theme: Theme) {
  // magik.js stores the choice (data-mg-remember on <html>) and announces it with magik:theme.
  if (window.Magik) window.Magik.theme.set({ theme })
  else document.documentElement.dataset.theme = theme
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
  const [theme, setThemeState] = useState<Theme>(currentTheme)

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
    const onTheme = (e: CustomEvent<{ theme: Theme }>) => setThemeState(e.detail.theme)
    document.addEventListener('magik:theme', onTheme)
    return () => document.removeEventListener('magik:theme', onTheme)
  }, [])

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

  const openChats = (
    <button
      type="button"
      className="mg-btn mg-btn--secondary mg-btn--sm rw-drawer-toggle"
      aria-label="Open chats"
      aria-expanded={sidebarOpen}
      aria-controls="rw-rail"
      onClick={() => setSidebarOpen(true)}
    >
      Chats
    </button>
  )

  return (
    <div className="rw-app" data-drawer={sidebarOpen ? 'open' : undefined}>
      <aside className="rw-rail mg-sidebar" id="rw-rail" aria-label="Chats">
        <div className="rw-rail__brand">
          <p className="mg-wordmark">
            <span className="mg-caret" aria-hidden="true">^</span>Rozmowy w Toku
          </p>
          <p className="rw-rail__tagline">Local, multi-agent group chats</p>
        </div>

        <button type="button" className="mg-btn mg-btn--secondary mg-btn--sm rw-rail__new" onClick={() => setDialog('create')}>
          <span className="mg-btn__glyph" aria-hidden="true">+</span>New chat
        </button>

        <div className="rw-rail__section">
          <h2 className="mg-rule mg-rule--sub">Chats</h2>
          <p className="mg-hint">Pick one to continue</p>
        </div>

        <ChatList
          chats={chats}
          selectedChatId={selectedChatId}
          onSelect={(id) => loadChat(id).catch(() => undefined)}
        />

        <div className="rw-rail__foot">
          <div className="mg-seg" role="radiogroup" aria-label="Theme">
            <label className="mg-seg__item" title="Switch to dark mode">
              <input type="radio" name="rw-theme" checked={theme === 'dark'} onChange={() => setTheme('dark')} />
              <span className="mg-seg__label">Dark</span>
            </label>
            <label className="mg-seg__item" title="Switch to light mode">
              <input type="radio" name="rw-theme" checked={theme === 'light'} onChange={() => setTheme('light')} />
              <span className="mg-seg__label">Light</span>
            </label>
          </div>
        </div>
      </aside>

      <button
        type="button"
        className="rw-scrim"
        aria-label="Close chats"
        tabIndex={sidebarOpen ? 0 : -1}
        onClick={() => setSidebarOpen(false)}
      />

      <main className="rw-main mg-layer-1">
        {error ? (
          <div className="rw-main__error">
            {openChats}
            <div className="mg-alert mg-alert--error rw-alert" role="alert">
              <span className="mg-alert__glyph" aria-hidden="true">×</span>
              <div className="mg-alert__body">
                <span className="mg-alert__key">Something went wrong</span>
                <pre className="rw-alert__detail">{error}</pre>
              </div>
              <button type="button" className="mg-btn mg-btn--ghost mg-btn--sm" onClick={() => setError(null)}>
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
            navButton={openChats}
            onRefresh={() => refreshChats().catch(() => undefined)}
            onMessagesChanged={setMessages}
            onOpenNewChat={() => setDialog('create')}
            onEditChat={() => setDialog('edit')}
            onDeleted={onDeletedChat}
          />
        )}
      </main>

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
