// DEV ONLY. Sample chats for the browser mock (dev/mock-api.ts) and for seeding an isolated Electron
// data directory (dev/seed-user-data.ts) when taking screenshots. Never imported by the app itself.
import type { Chat, DebugRunLog, Message, Participant } from '../shared/types'

const MIN = 60_000
const BASE = Date.now() - 9 * MIN
const at = (minutes: number, seconds = 0) => new Date(BASE + minutes * MIN + seconds * 1000).toISOString()

// Palette fills from magik-design-system/tokens/tokens.json (what the colour chooser stores).
const ORANGE = '#e5974c'
const CYAN = '#6cc7d7'
const VIOLET = '#d387c2'
const GREEN = '#8db456'

const WORKDIR = 'C:\\Users\\marez\\code\\rozmowy-w-toku'

const claude: Participant = {
  id: 'a_claude',
  type: 'claude',
  displayName: 'Claude',
  handle: 'claude',
  colorHex: ORANGE,
  persona: 'You are a careful reviewer. Verify claims, question assumptions, point out risks.',
  model: 'opus',
  access: 'read',
}
const codex: Participant = {
  id: 'a_codex',
  type: 'codex',
  displayName: 'Codex',
  handle: 'codex',
  colorHex: CYAN,
  persona: 'You are a pragmatic engineer. Be direct, rigorous, and helpful.',
  access: 'read',
}
const opencode: Participant = {
  id: 'a_opencode',
  type: 'opencode',
  displayName: 'OpenCode',
  handle: 'opencode',
  colorHex: VIOLET,
  persona: 'You check the other answers against the actual files and say plainly where they are wrong.',
  model: 'opencode/deepseek-v4-pro',
  access: 'read',
}

export const VERIFY_CHAT: Chat = {
  id: 'c_verify',
  title: 'Drop Tailwind after the restyle?',
  createdAt: at(0),
  updatedAt: at(7, 40),
  context: 'Verify each other. Be concrete and name one real risk.',
  workspaceDir: WORKDIR,
  participants: [claude, codex, opencode],
}

export const VERIFY_MESSAGES: Message[] = [
  {
    id: 'm1',
    ts: at(5),
    authorKind: 'user',
    authorId: 'user',
    authorDisplayName: 'You',
    text: 'In 3–4 sentences: now that every component comes from `magik-design-system`, can we remove Tailwind and daisyUI from this repo? Check package.json and src/ first, then name one concrete risk. @everyone',
    meta: { trigger: 'manual' },
  },
  {
    id: 'm2',
    ts: at(5, 21),
    authorKind: 'agent',
    authorId: 'a_claude',
    authorDisplayName: 'Claude',
    text:
      'Yes. `src/` has no utility classes left: every `className` is `mg-*` from the library or `rw-*` from `src/styles.css`. Dropping `@tailwindcss/vite` also drops Preflight, so the base reset now comes from `magik.css` alone.\n\nOne real risk: markdown answers with a raw `<table>` or `<pre>` used to rely on Preflight. Check that `.mg-prose--dense` covers them.',
    meta: { trigger: 'mention', provider: 'claude', model: 'opus', durationMs: 17_200 },
  },
  {
    id: 'm3',
    ts: at(5, 34),
    authorKind: 'agent',
    authorId: 'a_codex',
    authorDisplayName: 'Codex',
    text:
      'Agree with @claude, with one correction: `vite.config.ts` still listed `tailwindcss()` until this branch, so the plugin has to go in the same commit as the dependency or `npm run build` fails on a missing import.\n\nI checked the three places that matter:\n\n- `package.json`: `tailwindcss`, `@tailwindcss/vite`, `daisyui` removed\n- `src/main.tsx`: imports `magik.css` before `styles.css`\n- `index.html`: `class="mg"` and `data-mg-remember` on `<html>`\n\nRisk: the theme key moved from `theme` to `magik.theme`, so without the one-time copy every light-mode user opens in dark.',
    meta: { trigger: 'mention', provider: 'codex', durationMs: 36_400 },
  },
  {
    id: 'm4',
    ts: at(7, 40),
    authorKind: 'agent',
    authorId: 'a_opencode',
    authorDisplayName: 'OpenCode',
    text:
      'Verified both. @codex is right about the copy: `src/lib/legacyTheme.ts` runs before `magik-design-system` is imported, so the old choice survives. @claude\'s table risk does not apply: `.mg-prose` styles `table`, `th`, `td` and `pre` itself, and the build output has no Preflight rules left.\n\nThe risk I would add is offline use, and it is covered: the fonts ship from the package into `dist/assets/`, and the production CSP blocks any CDN.',
    meta: { trigger: 'mention', provider: 'opencode', model: 'opencode/deepseek-v4-pro', durationMs: 16_000 },
  },
]

export const SMOKE_CHAT: Chat = {
  id: 'c_smoke',
  title: 'PONG smoke test',
  createdAt: at(-60 * 26),
  updatedAt: at(-60 * 26 + 3),
  context: '',
  participants: [
    { ...claude, model: undefined, access: 'none' },
    {
      id: 'a_copilot',
      type: 'copilot',
      displayName: 'Copilot',
      handle: 'copilot',
      colorHex: GREEN,
      persona: '',
      access: 'none',
    },
  ],
}

export const SMOKE_MESSAGES: Message[] = [
  {
    id: 's1',
    ts: at(-60 * 26),
    authorKind: 'user',
    authorId: 'user',
    authorDisplayName: 'You',
    text: 'Reply with exactly: PONG\n@everyone',
    meta: { trigger: 'manual' },
  },
  {
    id: 's2',
    ts: at(-60 * 26, 9),
    authorKind: 'agent',
    authorId: 'a_claude',
    authorDisplayName: 'Claude',
    text: 'PONG',
    meta: { trigger: 'mention', provider: 'claude', durationMs: 4_100 },
  },
  {
    id: 's3',
    ts: at(-60 * 26, 14),
    authorKind: 'agent',
    authorId: 'a_copilot',
    authorDisplayName: 'Copilot',
    text: 'copilot exited with code 1:\n\n```\nError: The requested model is not supported.\n```',
    meta: { trigger: 'mention', provider: 'copilot', durationMs: 5_300, error: true },
  },
]

export const EMPTY_CHAT: Chat = {
  id: 'c_empty',
  title: 'Code review: mention parser',
  createdAt: at(-60 * 50),
  updatedAt: at(-60 * 50),
  context: 'Review electron/main/mentions/ for edge cases.',
  workspaceDir: WORKDIR,
  participants: [codex, { ...opencode, access: 'write' }],
}

export const SAMPLE_CHATS: Array<{ chat: Chat; messages: Message[] }> = [
  { chat: VERIFY_CHAT, messages: VERIFY_MESSAGES },
  { chat: SMOKE_CHAT, messages: SMOKE_MESSAGES },
  { chat: EMPTY_CHAT, messages: [] },
]

function run(p: Participant, start: number, durationMs: number, extra: Partial<DebugRunLog>): DebugRunLog {
  const tsStart = at(start)
  return {
    id: `r_${p.id}_${start}`,
    chatId: VERIFY_CHAT.id,
    participantId: p.id,
    participantDisplayName: p.displayName,
    provider: p.type,
    trigger: 'mention',
    tagSessionIndex: 1,
    status: 'finished',
    tsStart,
    tsEnd: new Date(Date.parse(tsStart) + durationMs).toISOString(),
    command: p.type,
    args: [],
    cwd: WORKDIR,
    timeoutMs: 420_000,
    access: p.access,
    promptLength: 2_184,
    promptPreview:
      'SYSTEM\nYou are Claude in a group chat with Codex and OpenCode. Chat context: Verify each other. Be concrete and name one real risk.\n\nUSER\n[You] In 3–4 sentences: now that every component comes from `magik-design-system`, can we remove Tailwind…',
    exitCode: 0,
    timedOut: false,
    ...extra,
  }
}

export const VERIFY_RUNS: DebugRunLog[] = [
  run(opencode, 5, 16_000, {
    command: 'node',
    args: ['C:\\Users\\marez\\AppData\\Roaming\\npm\\node_modules\\opencode-ai\\bin\\opencode', 'run', '--agent', 'plan', '-m', 'opencode/deepseek-v4-pro'],
    stdout: VERIFY_MESSAGES[3]!.text,
    stderr: 'opencode 1.4.2 · plan agent · read-only\n',
  }),
  run(codex, 5, 36_400, {
    command: 'C:\\Users\\marez\\AppData\\Roaming\\npm\\node_modules\\@openai\\codex\\bin\\codex.exe',
    args: ['exec', '-s', 'read-only', '-c', 'web_search="live"', '--ephemeral', '--skip-git-repo-check', '-'],
    stdout: VERIFY_MESSAGES[2]!.text,
  }),
  run(claude, 5, 17_200, {
    command: 'node',
    args: ['C:\\Users\\marez\\AppData\\Roaming\\npm\\node_modules\\@anthropic-ai\\claude-code\\cli.js', '-p', '--setting-sources', '', '--permission-mode', 'plan', '--model', 'opus'],
    stdout: VERIFY_MESSAGES[1]!.text,
  }),
]
