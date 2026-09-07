import path from 'node:path'

/** All app data lives under `<userData>/data/v1/chats`. */
export function chatsRootDir(userDataPath: string): string {
  return path.join(userDataPath, 'data', 'v1', 'chats')
}

export function chatsIndexFile(chatsRoot: string): string {
  return path.join(chatsRoot, 'index.json')
}

export function chatDir(chatsRoot: string, chatId: string): string {
  return path.join(chatsRoot, chatId)
}

export function chatMetaFile(chatsRoot: string, chatId: string): string {
  return path.join(chatDir(chatsRoot, chatId), 'chat.json')
}

export function chatMessagesFile(chatsRoot: string, chatId: string): string {
  return path.join(chatDir(chatsRoot, chatId), 'messages.jsonl')
}

/** Fallback working directory for agents when no workspace directory is configured. */
export function chatWorkspaceDir(chatsRoot: string, chatId: string): string {
  return path.join(chatDir(chatsRoot, chatId), 'workspace')
}
