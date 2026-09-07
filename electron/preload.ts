import { contextBridge, ipcRenderer } from 'electron'
import type { RendererApi } from '../shared/ipc'
import { IpcChannels } from '../shared/ipc'

function subscribe<T>(channel: string) {
  return (cb: (payload: T) => void) => {
    const listener = (_evt: unknown, payload: T) => cb(payload)
    ipcRenderer.on(channel, listener)
    return () => ipcRenderer.off(channel, listener)
  }
}

const api: RendererApi = {
  chats: {
    list: () => ipcRenderer.invoke(IpcChannels.ChatsList),
    create: (input) => ipcRenderer.invoke(IpcChannels.ChatsCreate, input),
    get: (chatId) => ipcRenderer.invoke(IpcChannels.ChatsGet, chatId),
    update: (input) => ipcRenderer.invoke(IpcChannels.ChatsUpdate, input),
    delete: (chatId) => ipcRenderer.invoke(IpcChannels.ChatsDelete, chatId),
  },
  messages: {
    list: (input) => ipcRenderer.invoke(IpcChannels.MessagesList, input),
    appendUser: (chatId, text) => ipcRenderer.invoke(IpcChannels.MessagesAppendUser, chatId, text),
    delete: (chatId, messageId) => ipcRenderer.invoke(IpcChannels.MessagesDelete, chatId, messageId),
  },
  agents: {
    run: (chatId, participantId, opts) => ipcRenderer.invoke(IpcChannels.AgentsRun, chatId, participantId, opts ?? {}),
    cancel: (chatId) => ipcRenderer.invoke(IpcChannels.AgentsCancel, chatId),
  },
  mentions: {
    resume: (chatId) => ipcRenderer.invoke(IpcChannels.MentionsResume, chatId),
  },
  dialog: {
    pickDirectory: () => ipcRenderer.invoke(IpcChannels.DialogPickDirectory),
  },
  debug: {
    listRuns: (chatId) => ipcRenderer.invoke(IpcChannels.DebugRunsList, chatId),
    clearRuns: (chatId) => ipcRenderer.invoke(IpcChannels.DebugRunsClear, chatId),
  },
  providers: {
    check: () => ipcRenderer.invoke(IpcChannels.ProvidersCheck),
  },
  events: {
    onAgentRunStatus: subscribe(IpcChannels.AgentRunStatus),
    onMessageAppended: subscribe(IpcChannels.MessagesAppended),
    onMentionState: subscribe(IpcChannels.MentionState),
  },
}

contextBridge.exposeInMainWorld('api', api)
