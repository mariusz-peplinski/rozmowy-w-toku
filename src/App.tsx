import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Chat, ChatId, ChatIndexEntry, Message } from '../shared/types'
import { ChatList } from './features/chats/ChatList'
import { ChatView } from './features/chats/ChatView'
import { ChatDialog } from './features/chats/ChatDialog'
import { useModalDialog } from './components/useModalDialog'

type Theme = 'dark' | 'light'
type DialogMode = 'create' | 'edit' | null

/** Below this width the rail is hidden and the chat list opens in a drawer (same breakpoint as styles.css). */
const NARROW = '(max-width: 899px)'

function currentTheme(): Theme {
  return window.Magik?.theme.get().theme ?? (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark')
}

function setTheme(theme: Theme) {
  // magik.js stores the choice (data-mg-remember on <html>) and announces it with magik:theme.
  if (window.Magik) window.Magik.theme.set({ theme })
  else document.documentElement.dataset.theme = theme
}

function Brand() {
  return (
    <div className="rw-rail__brand">
      <p className="mg-wordmark">
        <span className="mg-caret" aria-hidden="true">^</span>Rozmowy w Toku
      </p>
      <p className="rw-rail__tagline">Local, multi-agent group chats</p>
    </div>
  )
}

interface RailProps {
  chats: ChatIndexEntry[]
  selectedChatId: ChatId | null
  theme: Theme
  /** The theme radios' group name; the rail and the drawer can both be in the page. */
  themeName: string
  onSelect: (chatId: ChatId) => void
  onNewChat: () => void
}

/** Everything in the rail under the brand; shown in the sidebar, or in the drawer on narrow windows. */
function RailBody(props: RailProps) {
  const { chats, selectedChatId, theme, themeName, onSelect, onNewChat } = props
  return (
    <>
      <button type="button" className="mg-btn mg-btn--secondary mg-btn--sm rw-rail__new" onClick={onNewChat}>
        <span className="mg-btn__glyph" aria-hidden="true">+</span>New chat
      </button>

      <div className="rw-rail__section">
        <h2 className="mg-rule mg-rule--sub">Chats</h2>
        <p className="mg-hint">Pick one to continue</p>
      </div>

      <ChatList chats={chats} selectedChatId={selectedChatId} onSelect={onSelect} />

      <div className="rw-rail__foot">
        <div className="mg-seg" role="radiogroup" aria-label="Theme">
          <label className="mg-seg__item" title="Switch to dark mode">
            <input type="radio" name={themeName} checked={theme === 'dark'} onChange={() => setTheme('dark')} />
            <span className="mg-seg__label">Dark</span>
          </label>
          <label className="mg-seg__item" title="Switch to light mode">
            <input type="radio" name={themeName} checked={theme === 'light'} onChange={() => setTheme('light')} />
            <span className="mg-seg__label">Light</span>
          </label>
        </div>
      </div>
    </>
  )
}

/** The rail in a Magik drawer, rendered only while open; it closes itself after a pick and when the window widens. */
function ChatsDrawer(props: RailProps & { onClosed: () => void }) {
  const { onClosed, onSelect, onNewChat, ...rest } = props
  const drawer = useModalDialog(() => onClosed())
  const { close } = drawer

  useEffect(() => {
    const narrow = window.matchMedia(NARROW)
    const onChange = () => {
      if (!narrow.matches) close('wide')
    }
    narrow.addEventListener('change', onChange)
    return () => narrow.removeEventListener('change', onChange)
  }, [close])

  return (
    <dialog ref={drawer.ref} className="mg-drawer" id="rw-drawer" aria-label="Chats">
      <div className="mg-drawer__head">
        <Brand />
        <button type="button" className="mg-btn mg-btn--ghost mg-btn--icon mg-btn--sm" data-mg-close aria-label="Close chats">
          <span className="mg-btn__glyph" aria-hidden="true">×</span>
        </button>
      </div>
      <div className="mg-drawer__body">
        <div className="mg-sidebar rw-rail">
          <RailBody
            {...rest}
            onSelect={(id) => {
              close('select')
              onSelect(id)
            }}
            onNewChat={() => {
              close('new')
              onNewChat()
            }}
          />
        </div>
      </div>
    </dialog>
  )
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
      aria-haspopup="dialog"
      aria-expanded={sidebarOpen}
      aria-controls={sidebarOpen ? 'rw-drawer' : undefined}
      onClick={() => setSidebarOpen(true)}
    >
      Chats
    </button>
  )

  const rail: RailProps = {
    chats,
    selectedChatId,
    theme,
    themeName: 'rw-theme',
    onSelect: (id) => {
      loadChat(id).catch(() => undefined)
    },
    onNewChat: () => setDialog('create'),
  }

  return (
    <div className="rw-app">
      <aside className="rw-rail mg-sidebar" aria-label="Chats">
        <Brand />
        <RailBody {...rail} />
      </aside>

      {sidebarOpen ? <ChatsDrawer {...rail} themeName="rw-theme-drawer" onClosed={() => setSidebarOpen(false)} /> : null}

      <main className="rw-main mg-layer-1">
        {error ? (
          <div className="rw-main__error">
            {openChats}
            <div className="mg-alert mg-alert--error" role="alert">
              <span className="mg-alert__glyph" aria-hidden="true">×</span>
              <div className="mg-alert__body">
                <span className="mg-alert__key">Something went wrong</span>
                <pre className="rw-alert__detail">{error}</pre>
              </div>
              <div className="mg-alert__actions">
                <button type="button" className="mg-btn mg-btn--ghost mg-btn--sm" onClick={() => setError(null)}>
                  Dismiss
                </button>
              </div>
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
