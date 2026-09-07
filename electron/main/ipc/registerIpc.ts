import { BrowserWindow, dialog, ipcMain } from 'electron'
import type {
  AgentRunOptions,
  CreateChatInput,
  ListMessagesInput,
  Message,
  ProviderAvailability,
  UpdateChatInput,
} from '../../../shared/types'
import { IpcChannels } from '../../../shared/ipc'
import { AGENT_TYPES, PROVIDERS } from '../../../shared/providers'
import { ChatStore } from '../store/chatStore'
import { newId, nowIso } from '../util/ids'
import { resolveCommand } from '../util/resolveCommand'
import { AgentService } from '../agents/agentService'
import { MentionEngine } from '../mentions/mentionEngine'
import { DebugLogStore } from '../debug/debugLogStore'

export function registerIpcHandlers(opts: { chatStore: ChatStore; chatsRoot: string }): void {
  const { chatStore, chatsRoot } = opts
  const debugLogStore = new DebugLogStore()

  const broadcast = (channel: string, payload: unknown) => {
    for (const w of BrowserWindow.getAllWindows()) w.webContents.send(channel, payload)
  }

  const agentService = new AgentService({
    chatsRoot,
    chatStore,
    debugLogStore,
    onRunStatus: (evt) => broadcast(IpcChannels.AgentRunStatus, evt),
  })
  const mentionEngine = new MentionEngine({
    chatStore,
    agentService,
    onMessageAppended: (chatId, message) => broadcast(IpcChannels.MessagesAppended, { chatId, message }),
    onMentionState: (chatId, mentionPaused, pendingMentionParticipantIds) =>
      broadcast(IpcChannels.MentionState, { chatId, mentionPaused, pendingMentionParticipantIds }),
  })

  /** Mention fan-out runs in the background; the IPC call returns as soon as the trigger message is stored. */
  const fanOut = (chatId: string, trigger: Message) => {
    mentionEngine.runFromTriggerMessage(chatId, trigger).catch((err) => {
      console.error('Mention engine failed', err)
      broadcast(IpcChannels.MentionState, { chatId, mentionPaused: false, pendingMentionParticipantIds: [] })
    })
  }

  ipcMain.handle(IpcChannels.ChatsList, () => chatStore.listChats())
  ipcMain.handle(IpcChannels.ChatsCreate, (_e, input: CreateChatInput) => chatStore.createChat(input))
  ipcMain.handle(IpcChannels.ChatsGet, (_e, chatId: string) => chatStore.getChat(chatId))
  ipcMain.handle(IpcChannels.ChatsUpdate, (_e, input: UpdateChatInput) => chatStore.updateChat(input))
  ipcMain.handle(IpcChannels.ChatsDelete, async (_e, chatId: string) => {
    agentService.cancelChat(chatId)
    debugLogStore.clearRuns(chatId)
    await chatStore.deleteChat(chatId)
  })

  ipcMain.handle(IpcChannels.MessagesList, (_e, input: ListMessagesInput) => chatStore.listMessages(input.chatId, input.limit))
  ipcMain.handle(IpcChannels.MessagesDelete, (_e, chatId: string, messageId: string) => chatStore.deleteMessage(chatId, messageId))

  ipcMain.handle(IpcChannels.MessagesAppendUser, async (_e, chatId: string, text: string) => {
    const msg: Message = {
      id: newId('m'),
      ts: nowIso(),
      authorKind: 'user',
      authorId: 'user',
      authorDisplayName: 'You',
      text,
      meta: { trigger: 'manual' },
    }
    await chatStore.appendMessage(chatId, msg)
    broadcast(IpcChannels.MessagesAppended, { chatId, message: msg })
    fanOut(chatId, msg)
    return msg
  })

  ipcMain.handle(IpcChannels.AgentsRun, async (_e, chatId: string, participantId: string, options?: AgentRunOptions) => {
    const msg = await agentService.runAgent(chatId, participantId, options ?? {})
    broadcast(IpcChannels.MessagesAppended, { chatId, message: msg })
    if (!msg.meta.error) fanOut(chatId, msg)
    return msg
  })

  ipcMain.handle(IpcChannels.AgentsCancel, (_e, chatId: string) => agentService.cancelChat(chatId))

  ipcMain.handle(IpcChannels.MentionsResume, (_e, chatId: string) => {
    mentionEngine.resume(chatId).catch((err) => console.error('Mention resume failed', err))
  })

  ipcMain.handle(IpcChannels.DebugRunsList, (_e, chatId: string) => debugLogStore.listRuns(chatId))
  ipcMain.handle(IpcChannels.DebugRunsClear, (_e, chatId: string) => debugLogStore.clearRuns(chatId))

  ipcMain.handle(IpcChannels.ProvidersCheck, async () => {
    const entries = await Promise.all(
      AGENT_TYPES.map(async (type) => [type, { available: (await resolveCommand(PROVIDERS[type].command)) !== null }] as const),
    )
    return Object.fromEntries(entries) as ProviderAvailability
  })

  ipcMain.handle(IpcChannels.DialogPickDirectory, async (evt) => {
    const win = BrowserWindow.fromWebContents(evt.sender)
    const options = { properties: ['openDirectory' as const], title: 'Choose a working directory' }
    const res = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options)
    return res.canceled ? null : (res.filePaths[0] ?? null)
  })
}
