// DEV ONLY. A fake `window.api` so the renderer can run in a plain browser (`npm run dev:browser`) for
// styling work and screenshots, without Electron, without agent CLIs and without touching real app data.
// vite.browser.config.ts injects this file; vite.config.ts (dev, build, package) never sees it.
//
// URL parameters (all optional):
//   scenario=verify|nochats|error   sample chats (default), no chats, or a failing chats.list
//   chat=<id>                       chat to open (c_verify, c_smoke, c_empty); stored as lastChatId
//   theme=dark|light                written to magik.theme before magik.js reads it
//   legacy=light|dark               writes the pre-Magik `theme` key instead (tests the one-time migration)
//   loading=1                       messages.list never resolves after the first chat (switch chats to see it)
//   running=<participantId,...>     those agents show as running from the start
//   hold=1                          agent runs never finish (running state stays on screen)
//   paused=1                        mention fan-out reports "paused"
//   missing=<type,...>              these CLIs are reported as not installed
//   fail=send|run|save              that action rejects with a realistic error
//   delay=<ms>                      how long saving a chat takes (default 300)
//   do=<step>                       repeatable, run in order after the first render:
//                                   click:<css selector> | type:<text> | key:<Key> | wait:<ms>
import type { RendererApi } from '../shared/ipc'
import type {
  AgentRunStatus,
  AgentRunStatusEvent,
  Chat,
  ChatIndexEntry,
  DebugRunLog,
  MentionStateEvent,
  Message,
  MessageAppendedEvent,
  Participant,
  ParticipantInput,
  ProviderAvailability,
} from '../shared/types'
import { AGENT_TYPES, PROVIDERS } from '../shared/providers'
import { SAMPLE_CHATS, VERIFY_CHAT, VERIFY_RUNS } from './sample-data'

const q = new URLSearchParams(location.search)
const list = (name: string) => (q.get(name) ?? '').split(',').filter(Boolean)
const fail = new Set(list('fail'))
const hold = q.get('hold') === '1'
const scenario = q.get('scenario') ?? 'verify'
const saveDelay = Number(q.get('delay') ?? 300)

try {
  const theme = q.get('theme')
  if (theme === 'light' || theme === 'dark') localStorage.setItem('magik.theme', theme)
  const legacy = q.get('legacy')
  if (legacy === 'light' || legacy === 'dark') {
    localStorage.removeItem('magik.theme')
    localStorage.setItem('theme', legacy)
  }
  const chat = q.get('chat')
  if (chat) localStorage.setItem('lastChatId', chat)
} catch {
  /* storage off: the app copes */
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
const now = () => new Date().toISOString()
let seq = 0
const newId = (prefix: string) => `${prefix}_mock${++seq}`

const chats = new Map<string, Chat>()
const messages = new Map<string, Message[]>()
const runs = new Map<string, DebugRunLog[]>()
if (scenario !== 'nochats') {
  for (const s of SAMPLE_CHATS) {
    chats.set(s.chat.id, clone(s.chat))
    messages.set(s.chat.id, clone(s.messages))
  }
  runs.set(VERIFY_CHAT.id, clone(VERIFY_RUNS))
}

type Listener<T> = (payload: T) => void
function channel<T>() {
  const listeners = new Set<Listener<T>>()
  return {
    on(cb: Listener<T>) {
      listeners.add(cb)
      return () => void listeners.delete(cb)
    },
    emit(payload: T) {
      for (const cb of [...listeners]) cb(payload)
    },
  }
}
const runStatus = channel<AgentRunStatusEvent>()
const appended = channel<MessageAppendedEvent>()
const mentionState = channel<MentionStateEvent>()

function getChat(chatId: string): Chat {
  const chat = chats.get(chatId)
  if (!chat) throw new Error(`Error invoking remote method 'chats:get': Error: Chat not found: ${chatId}`)
  return chat
}

function handleFor(name: string, taken: Set<string>): string {
  // Same rule as ChatStore.assignHandles.
  const base = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'agent'
  let handle = base
  for (let i = 2; taken.has(handle); i++) handle = `${base}-${i}`
  taken.add(handle)
  return handle
}

function toParticipants(inputs: ParticipantInput[]): Participant[] {
  const taken = new Set<string>()
  return inputs.map((p) => ({ ...p, id: p.id ?? newId('p'), handle: handleFor(p.displayName, taken) }))
}

function touch(chatId: string) {
  getChat(chatId).updatedAt = now()
}

function store(chatId: string, message: Message) {
  messages.set(chatId, [...(messages.get(chatId) ?? []), message])
  touch(chatId)
  appended.emit({ chatId, message })
}

const cancelled = new Set<string>()
let listed = 0

async function runAgent(chatId: string, participantId: string, trigger: 'manual' | 'mention'): Promise<Message> {
  const chat = getChat(chatId)
  const p = chat.participants.find((x) => x.id === participantId)
  if (!p) throw new Error(`Error invoking remote method 'agents:run': Error: Participant not found: ${participantId}`)
  const runId = newId('r')
  const started = Date.now()
  const log: DebugRunLog = {
    id: runId,
    chatId,
    participantId,
    participantDisplayName: p.displayName,
    provider: p.type,
    trigger,
    status: 'running',
    tsStart: now(),
    command: PROVIDERS[p.type].command,
    args: ['(mock run, no CLI was started)'],
    cwd: p.workspaceDir || chat.workspaceDir || '(chat workspace)',
    timeoutMs: 180_000,
    access: p.access,
    promptLength: 512,
    promptPreview: `[mock] ${chat.context || 'No context'}`,
  }
  runs.set(chatId, [log, ...(runs.get(chatId) ?? [])])
  const status = (s: AgentRunStatus) => runStatus.emit({ runId, chatId, participantId, status: s, ts: now() })
  status('running')
  if (hold) await new Promise<never>(() => undefined)
  await wait(1200 + Math.random() * 800)

  const failed = fail.has('run') || cancelled.has(chatId)
  const result: AgentRunStatus = cancelled.has(chatId) ? 'cancelled' : failed ? 'error' : 'finished'
  const text = failed
    ? `${p.type} exited with code 1:\n\n\`\`\`\nError: The requested model is not supported.\n\`\`\``
    : `Mock reply from **${p.displayName}**. No CLI was started; this text comes from \`dev/mock-api.ts\`.`
  Object.assign(log, {
    status: result,
    tsEnd: now(),
    exitCode: failed ? 1 : 0,
    stdout: failed ? '' : text,
    stderr: failed ? 'Error: The requested model is not supported.\n' : '',
    error: failed ? `${p.type} exited with code 1` : undefined,
  })
  status(result)
  const message: Message = {
    id: newId('m'),
    ts: now(),
    authorKind: 'agent',
    authorId: p.id,
    authorDisplayName: p.displayName,
    text,
    meta: { trigger, provider: p.type, model: p.model, durationMs: Date.now() - started, error: failed || undefined },
  }
  store(chatId, message)
  return message
}

/** Rough imitation of the mention engine: one round for the agents a user message mentions. */
function fanOut(chatId: string, text: string) {
  const chat = getChat(chatId)
  const lower = text.toLowerCase()
  const targets = lower.includes('@everyone')
    ? chat.participants
    : chat.participants.filter((p) => lower.includes(`@${p.handle.toLowerCase()}`))
  cancelled.delete(chatId)
  for (const p of targets) runAgent(chatId, p.id, 'mention').catch(() => undefined)
}

const api: RendererApi = {
  chats: {
    async list() {
      if (scenario === 'error')
        throw new Error(
          "Error invoking remote method 'chats:list': SyntaxError: Unexpected token '}' in JSON at position 412 (data/v1/chats/index.json)",
        )
      return [...chats.values()]
        .map<ChatIndexEntry>(({ id, title, createdAt, updatedAt }) => ({ id, title, createdAt, updatedAt }))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    },
    async create(input) {
      await wait(saveDelay)
      if (fail.has('save')) throw new Error("Error invoking remote method 'chats:create': Error: EACCES: permission denied")
      const chat: Chat = {
        id: newId('c'),
        title: input.title?.trim() || `New chat ${new Date().toLocaleDateString()}`,
        createdAt: now(),
        updatedAt: now(),
        context: input.context,
        workspaceDir: input.workspaceDir,
        participants: toParticipants(input.participants),
      }
      chats.set(chat.id, chat)
      messages.set(chat.id, [])
      return clone(chat)
    },
    async get(chatId) {
      return clone(getChat(chatId))
    },
    async update(input) {
      await wait(saveDelay)
      if (fail.has('save')) throw new Error("Error invoking remote method 'chats:update': Error: EACCES: permission denied")
      const chat = getChat(input.chatId)
      Object.assign(chat, {
        title: input.title,
        context: input.context,
        workspaceDir: input.workspaceDir,
        participants: toParticipants(input.participants),
        updatedAt: now(),
      })
      return clone(chat)
    },
    async delete(chatId) {
      chats.delete(chatId)
      messages.delete(chatId)
      runs.delete(chatId)
    },
  },
  messages: {
    async list({ chatId, limit = 200 }) {
      if (q.get('loading') === '1' && listed++ > 0) return new Promise<never>(() => undefined)
      getChat(chatId)
      return clone((messages.get(chatId) ?? []).slice(-limit))
    },
    async appendUser(chatId, text) {
      await wait(150)
      if (fail.has('send'))
        throw new Error("Error invoking remote method 'messages:appendUser': Error: ENOSPC: no space left on device, write")
      const message: Message = {
        id: newId('m'),
        ts: now(),
        authorKind: 'user',
        authorId: 'user',
        authorDisplayName: 'You',
        text,
        meta: { trigger: 'manual' },
      }
      store(chatId, message)
      fanOut(chatId, text)
      return clone(message)
    },
    async delete(chatId, messageId) {
      messages.set(chatId, (messages.get(chatId) ?? []).filter((m) => m.id !== messageId))
    },
  },
  agents: {
    run: (chatId, participantId, opts) => runAgent(chatId, participantId, opts?.trigger ?? 'manual'),
    async cancel(chatId) {
      cancelled.add(chatId)
    },
  },
  mentions: {
    async resume(chatId) {
      mentionState.emit({ chatId, mentionPaused: false, pendingMentionParticipantIds: [] })
    },
  },
  dialog: {
    async pickDirectory() {
      return 'C:\\Users\\you\\code\\sample-project'
    },
  },
  debug: {
    async listRuns(chatId) {
      await wait(200)
      return clone(runs.get(chatId) ?? [])
    },
    async clearRuns(chatId) {
      runs.delete(chatId)
    },
  },
  providers: {
    async check() {
      const missing = new Set(list('missing'))
      return Object.fromEntries(AGENT_TYPES.map((t) => [t, { available: !missing.has(t) }])) as ProviderAvailability
    },
  },
  events: {
    onAgentRunStatus: runStatus.on,
    onMessageAppended: appended.on,
    onMentionState: mentionState.on,
  },
}

window.api = api

// Initial states that normally arrive as events from the main process.
async function startupEvents() {
  await wait(400)
  const chatId = localStorage.getItem('lastChatId') ?? VERIFY_CHAT.id
  for (const participantId of list('running')) {
    runStatus.emit({ runId: newId('r'), chatId, participantId, status: 'running', ts: now() })
  }
  if (q.get('paused') === '1') mentionState.emit({ chatId, mentionPaused: true, pendingMentionParticipantIds: [] })
}

function setText(el: HTMLTextAreaElement | HTMLInputElement, text: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(el, text)
  el.setSelectionRange(text.length, text.length)
  el.dispatchEvent(new Event('input', { bubbles: true }))
}

// Scripted steps so a headless screenshot (which cannot click) can show dialogs, menus and states.
async function steps() {
  await wait(700)
  for (const step of q.getAll('do')) {
    const i = step.indexOf(':')
    const kind = step.slice(0, i)
    const arg = step.slice(i + 1)
    if (kind === 'wait') await wait(Number(arg))
    else if (kind === 'click') {
      const el = document.querySelector<HTMLElement>(arg)
      if (!el) console.warn(`[mock] no element for ${arg}`)
      el?.click()
    } else if (kind === 'type') {
      const active = document.activeElement
      const el =
        active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement
          ? active
          : document.querySelector<HTMLTextAreaElement>('.mg-composer__input')
      if (el) {
        el.focus()
        setText(el, arg)
      }
    } else if (kind === 'key') {
      const target = document.activeElement ?? document.body
      target.dispatchEvent(new KeyboardEvent('keydown', { key: arg, bubbles: true, cancelable: true }))
    }
    await wait(250)
  }
}

void startupEvents().then(steps)
