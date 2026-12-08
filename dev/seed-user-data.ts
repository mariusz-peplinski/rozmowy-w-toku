// DEV ONLY. Writes the sample chats from dev/sample-data.ts into an isolated Electron data directory, so the
// built app can be screenshotted with realistic content without touching your real chats:
//
//   node dev/seed-user-data.ts <dir>            (Node 22.18+ runs .ts directly)
//   RWT_USER_DATA=<dir> RWT_SCREENSHOT=out.png npx electron .
//
// Refuses to write into a directory that already holds chats, so it cannot overwrite real data by accident.
import fs from 'node:fs'
import path from 'node:path'
import { SAMPLE_CHATS } from './sample-data.ts'

const dir = process.argv[2]
if (!dir) {
  console.error('usage: node dev/seed-user-data.ts <empty or new directory>')
  process.exit(1)
}
const root = path.resolve(dir, 'data', 'v1', 'chats')
if (fs.existsSync(path.join(root, 'index.json'))) {
  console.error(`${root} already has chats; pick a fresh directory`)
  process.exit(1)
}

fs.mkdirSync(root, { recursive: true })
for (const { chat, messages } of SAMPLE_CHATS) {
  const chatDir = path.join(root, chat.id)
  fs.mkdirSync(chatDir, { recursive: true })
  fs.writeFileSync(path.join(chatDir, 'chat.json'), JSON.stringify(chat, null, 2))
  fs.writeFileSync(path.join(chatDir, 'messages.jsonl'), messages.map((m) => JSON.stringify(m) + '\n').join(''))
}
const chats = SAMPLE_CHATS.map(({ chat: { id, title, createdAt, updatedAt } }) => ({ id, title, createdAt, updatedAt }))
fs.writeFileSync(path.join(root, 'index.json'), JSON.stringify({ version: 1, chats }, null, 2))
console.log(`seeded ${chats.length} chats into ${root}`)
