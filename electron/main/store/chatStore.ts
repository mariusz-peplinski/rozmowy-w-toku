import fs from 'node:fs/promises'
import type {
  Chat,
  ChatId,
  ChatIndexEntry,
  CreateChatInput,
  Message,
  Participant,
  ParticipantInput,
  UpdateChatInput,
} from '../../../shared/types'
import { chatDir, chatMessagesFile, chatMetaFile, chatsIndexFile } from '../data/paths'
import { appendJsonlLine, ensureDir, pathExists, readJsonFile, readJsonlFile, writeJsonFileAtomic, writeTextFileAtomic } from '../util/fsUtil'
import { newId, nowIso } from '../util/ids'
import { rewriteMentions, type MentionRewrite } from '../mentions/mentionParser'

type ChatsIndexFile = { version: 1; chats: ChatIndexEntry[] }

type MessageDeleteEvent = { kind: 'delete'; id: string; ts: string; targetMessageId: string }

function isDeleteEvent(x: unknown): x is MessageDeleteEvent {
  return typeof x === 'object' && x !== null && (x as { kind?: unknown }).kind === 'delete'
}

function slugifyHandle(displayName: string): string {
  const base = displayName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
  return base || 'agent'
}

function assignHandles(participants: ParticipantInput[]): Participant[] {
  const used = new Map<string, number>()
  return participants.map((p, i) => {
    const displayName = p.displayName.trim() || `Agent ${i + 1}`
    const base = slugifyHandle(displayName)
    const n = used.get(base) ?? 0
    used.set(base, n + 1)
    return {
      id: p.id ?? newId('a'),
      type: p.type,
      displayName,
      handle: n === 0 ? base : `${base}-${n + 1}`,
      colorHex: p.colorHex,
      persona: p.persona,
      model: p.model?.trim() || undefined,
      access: p.access,
      workspaceDir: p.workspaceDir?.trim() || undefined,
    }
  })
}

/** Pre-2026 chats stored `roaming: {enabled, workspaceDir, mode}` instead of `access`/`workspaceDir`. */
type LegacyParticipant = Participant & { roaming?: { enabled: boolean; workspaceDir?: string } }

function migrateChat(chat: Chat): Chat {
  let changed = false
  const participants = (chat.participants as LegacyParticipant[]).map((p) => {
    let next: LegacyParticipant = p
    // Gemini CLI was dropped (personal Google accounts moved to Antigravity, same models).
    if ((next.type as string) === 'gemini') {
      changed = true
      next = { ...next, type: 'agy' }
    }
    if (!next.roaming) return next
    changed = true
    const { roaming, ...rest } = next
    return {
      ...rest,
      access: roaming.enabled ? 'write' : 'none',
      workspaceDir: roaming.enabled ? roaming.workspaceDir : undefined,
    } satisfies Participant
  })
  return changed ? { ...chat, participants } : chat
}

export class ChatStore {
  private readonly indexFile: string

  constructor(private readonly chatsRoot: string) {
    this.indexFile = chatsIndexFile(chatsRoot)
  }

  async init(): Promise<void> {
    await ensureDir(this.chatsRoot)
    if (!(await pathExists(this.indexFile))) await this.writeIndex({ version: 1, chats: [] })
  }

  async listChats(): Promise<ChatIndexEntry[]> {
    const idx = await this.readIndex()
    return [...idx.chats].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }

  async getChat(chatId: ChatId): Promise<Chat> {
    return migrateChat(await readJsonFile<Chat>(chatMetaFile(this.chatsRoot, chatId)))
  }

  async createChat(input: CreateChatInput): Promise<Chat> {
    const now = nowIso()
    const chat: Chat = {
      id: newId('c'),
      title: input.title?.trim() || `New chat ${new Date().toLocaleDateString()}`,
      createdAt: now,
      updatedAt: now,
      context: input.context,
      workspaceDir: input.workspaceDir?.trim() || undefined,
      participants: assignHandles(input.participants.map((p) => ({ ...p, id: undefined }))),
    }

    await ensureDir(chatDir(this.chatsRoot, chat.id))
    await writeJsonFileAtomic(chatMetaFile(this.chatsRoot, chat.id), chat)
    await fs.writeFile(chatMessagesFile(this.chatsRoot, chat.id), '', 'utf8')
    await this.upsertIndexEntry(chat)
    return chat
  }

  async updateChat(input: UpdateChatInput): Promise<Chat> {
    const existing = await this.getChat(input.chatId)
    const participants = assignHandles(input.participants)

    const oldById = new Map(existing.participants.map((p) => [p.id, p]))
    const rewrites: MentionRewrite[] = []
    for (const p of participants) {
      const old = oldById.get(p.id)
      if (!old || (old.handle === p.handle && old.displayName === p.displayName)) continue
      rewrites.push({ oldHandle: old.handle, oldDisplayName: old.displayName, newHandle: p.handle, newDisplayName: p.displayName })
    }
    if (rewrites.length > 0) await this.rewriteMentionsInMessages(existing.id, rewrites)

    const next: Chat = {
      ...existing,
      title: input.title.trim() || existing.title,
      context: input.context,
      workspaceDir: input.workspaceDir?.trim() || undefined,
      participants,
      updatedAt: nowIso(),
    }
    await writeJsonFileAtomic(chatMetaFile(this.chatsRoot, next.id), next)
    await this.upsertIndexEntry(next)
    return next
  }

  async deleteChat(chatId: ChatId): Promise<void> {
    const idx = await this.readIndex()
    idx.chats = idx.chats.filter((c) => c.id !== chatId)
    await this.writeIndex(idx)
    await fs.rm(chatDir(this.chatsRoot, chatId), { recursive: true, force: true })
  }

  async appendMessage(chatId: ChatId, message: Message): Promise<void> {
    await appendJsonlLine(chatMessagesFile(this.chatsRoot, chatId), message)
    await this.touchChatIndex(chatId, message.ts)
  }

  async deleteMessage(chatId: ChatId, messageId: string): Promise<void> {
    const evt: MessageDeleteEvent = { kind: 'delete', id: newId('del'), ts: nowIso(), targetMessageId: messageId }
    await appendJsonlLine(chatMessagesFile(this.chatsRoot, chatId), evt)
    await this.touchChatIndex(chatId, evt.ts)
  }

  async listMessages(chatId: ChatId, limit = 200): Promise<Message[]> {
    const file = chatMessagesFile(this.chatsRoot, chatId)
    if (!(await pathExists(file))) return []
    const all = await readJsonlFile<Message | MessageDeleteEvent>(file)
    const deleted = new Set<string>()
    const messages: Message[] = []
    for (const item of all) {
      if (isDeleteEvent(item)) deleted.add(item.targetMessageId)
      else messages.push(item)
    }
    const kept = messages.filter((m) => !deleted.has(m.id))
    return kept.length <= limit ? kept : kept.slice(kept.length - limit)
  }

  private readIndex(): Promise<ChatsIndexFile> {
    return readJsonFile<ChatsIndexFile>(this.indexFile)
  }

  private writeIndex(idx: ChatsIndexFile): Promise<void> {
    return writeJsonFileAtomic(this.indexFile, idx)
  }

  private async upsertIndexEntry(chat: Chat): Promise<void> {
    const entry: ChatIndexEntry = { id: chat.id, title: chat.title, createdAt: chat.createdAt, updatedAt: chat.updatedAt }
    const idx = await this.readIndex()
    const i = idx.chats.findIndex((c) => c.id === entry.id)
    if (i >= 0) idx.chats[i] = entry
    else idx.chats.push(entry)
    await this.writeIndex(idx)
  }

  private async touchChatIndex(chatId: ChatId, updatedAt: string): Promise<void> {
    const idx = await this.readIndex()
    const entry = idx.chats.find((c) => c.id === chatId)
    if (!entry) return
    entry.updatedAt = updatedAt
    await this.writeIndex(idx)
  }

  private async rewriteMentionsInMessages(chatId: ChatId, rewrites: MentionRewrite[]): Promise<void> {
    const file = chatMessagesFile(this.chatsRoot, chatId)
    if (!(await pathExists(file))) return
    const all = await readJsonlFile<Message | MessageDeleteEvent>(file)
    let changed = false
    const rewritten = all.map((item) => {
      if (isDeleteEvent(item)) return item
      const text = rewriteMentions(item.text, rewrites)
      if (text === item.text) return item
      changed = true
      return { ...item, text }
    })
    if (changed) await writeTextFileAtomic(file, rewritten.map((l) => JSON.stringify(l)).join('\n') + '\n')
  }
}
