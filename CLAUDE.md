# Rozmowy w Toku — notes for Claude Code

Electron app: group chats where each participant is a local AI coding CLI (Claude Code, Codex, Antigravity,
GitHub Copilot, Kimi Code, OpenCode). The app shells out to the CLI, captures stdout, and shows it
as a chat message. Main use case: ask one question and have several agents (same or different) answer and
verify each other; @mentions trigger follow-up rounds.

## Stack
- Electron 44, Vite 8, React 18, TypeScript (strict), react-markdown, ESLint 8 (`.eslintrc.cjs`).
- UI: Magik Design System (`magik-design-system`, pinned to tag v0.3.3 from GitHub; npm records it as
  `github:…#v0.3.3`, and `npm ci` fetches the locked commit over HTTPS). `src/main.tsx` imports the flat
  `magik-design-system/dist/magik.css` (the flat build that Magik's install guide prescribes for bundlers;
  some drop `magik.css`'s `@import` chain silently) and `magik.js` (window.Magik: theme, dialogs and
  drawers, spinners, `palette.nearest`); `<html class="mg" data-mg-remember>`. Use the `mg-*` components
  from its `docs/components.md` straight in JSX (drawer, `mg-swatches`, `mg-tag--inline`, `mg-alert__actions`,
  `mg-code--compact`…). Messages are fully the library's: `mg-msg--user` / `--agent` with an `mg-msg__speaker`
  line, Copy/Delete in `mg-msg__actions--reveal` (hover, focus, always on touch; they appear over the end of
  the line, so Delete carries `data-mg-confirm`: magik.js arms it on the first click, "Delete?", and only a
  second, separate click reaches `onClick`; keep no armed state in React), `mg-mention` in the text;
  `src/styles.css` holds only the app's layout (`rw-*` classes) and must use `--mg-*` tokens (spacing through
  `--mg-space-*` / `--mg-space-fine-*`), no literal colours. Density tokens may be re-declared on `:root`
  within the library's ranges (`--mg-rail: 272px`; only `.mg-window` reads it, so `.rw-app` uses it itself).
  No Tailwind, no daisyUI, no icon library: glyphs (`+ × ✓ !`) come from the system. Persona colours are
  the 7 palette colours plus Magik's neutral grey: `src/lib/palette.ts` maps any stored hex with
  `Magik.palette.nearest(hex, { neutral: true })` for `mg-tag--*` / `mg-chip--*` (a grey, also one from the
  old free picker, is a plain tag and checks the grey swatch), and stores the token fill hex (grey:
  `--mg-c-neutral-fill`). New agents get one of the 7. Swatches keep their names as `.mg-sr` text plus a
  `title`.
- Dialogs: `components/useModalDialog.ts` opens a React-rendered `mg-dialog` / `mg-drawer` with
  `Magik.dialog`. Focus target = `data-mg-autofocus`; `data-mg-busy` keeps it open while saving.
- Theme: Magik's own switch (`Magik.theme.set`, localStorage `magik.theme`, default dark + cool).
  `public/theme-boot.js` (a plain script in `<head>`, allowed by the CSP) applies the stored theme before the
  first paint and copies the pre-Magik `theme` key once (the recipe in Magik's install.md).
- Icon: `public/icon.svg` (favicon) and `public/icon.png` (1024 px, rendered from the SVG: Electron cannot
  load an SVG window icon) for the window and electron-builder. Re-render the PNG when the SVG changes.
- No test framework; correctness is checked with `npm run check` + the smoke recipe below.

## Layout
- `shared/types.ts` — data model (Chat, Participant, Message, events). `shared/ipc.ts` — `window.api`
  contract + channel names. `shared/providers.ts` — provider registry (label, command, model suggestions,
  access-level descriptions). Both processes import from `shared/`.
- `electron/main.ts` — window, CSP (prod only), `RWT_USER_DATA` / `RWT_SCREENSHOT` env hooks.
- `electron/main/providers/providers.ts` — **the per-CLI flag matrix** (`buildProviderCommand`), transcript
  budgets and timeouts per access level. Change CLI flags here only.
- `electron/main/providers/runProcess.ts` — spawn + stdin + timeout + cancel (process-tree kill on Windows).
- `electron/main/util/resolveCommand.ts` — PATH lookup; unwraps npm `.cmd` shims on Windows so we spawn
  `node script.js` / the real `.exe` directly (Node refuses to spawn `.cmd` without a shell).
- `electron/main/agents/prompt.ts` — builds `{system, user}`; transcript is trimmed at message boundaries.
- `electron/main/agents/agentService.ts` — runs one agent, records a `DebugRunLog`, tracks running processes.
- `electron/main/mentions/` — mention parsing (+ rename rewriting) and the fan-out engine (max 3 rounds,
  parallel per round, per-chat queue).
- `electron/main/store/chatStore.ts` — JSON/JSONL persistence under `<userData>/data/v1/chats`, atomic
  writes, legacy `roaming` → `access` migration on read.
- `src/` — renderer. `features/chats/ChatDialog.tsx` (create/edit), `ParticipantEditor.tsx`, `ChatView.tsx`,
  `MessageBubble.tsx` (memoized), `features/debug/DebugPanel.tsx`, `lib/mentions.ts`, `lib/time.ts`,
  `lib/palette.ts`, `components/useModalDialog.ts` (React-owned `mg-dialog` / `mg-drawer`),
  `components/Spinner.tsx`, `styles.css` (layout only). `App.tsx` renders the rail twice on narrow windows:
  the sidebar (hidden below 900px) and the drawer opened by "Chats".
- `dev/` — DEV ONLY, never part of a build: `mock-api.ts` (fake `window.api` for `npm run dev:browser`, URL
  parameters documented at the top), `url-storage.js` (applies its theme/legacy/chat parameters before
  `theme-boot.js` runs), `sample-data.ts`, `seed-user-data.ts` (sample chats into a scratch `RWT_USER_DATA`
  dir for screenshots). `vite.browser.config.ts` injects both scripts in `serve` only.

## Commands
```
npm run dev        # Vite + Electron with HMR
npm run dev:browser  # renderer only, in a browser at http://127.0.0.1:5199 with the dev/ mock (no CLIs run)
npm run check      # tsc --noEmit && eslint (run before finishing any change)
npm run build      # renderer + main + preload into dist/ and dist-electron/
npm run package    # electron-builder installers into release/
RWT_SCREENSHOT=out.png npx electron .            # boot the built app, capture the window, quit
RWT_SCREENSHOT_JS="document.querySelector('[title^=Edit]').click()" ...   # run JS in the page before capturing
RWT_USER_DATA=C:/tmp/rwt npx electron .          # isolated data dir (fresh chats)
node dev/seed-user-data.ts C:/tmp/rwt            # fill a fresh data dir with the sample chats first
```

## Access levels (per participant)
`none` = no tools, cheapest; `read` = read files in the working dir + web search; `write` = edits + commands.
Working dir = participant override → chat `workspaceDir` → `<userData>/.../<chat>/workspace`.
Timeouts: none 3 min, read 7 min, write 15 min. Stop button kills the process tree.

## CLI gotchas (verified 2026-09 on Windows; re-check with `<cli> --help` when a run fails)
- **claude**: prompt on stdin; `--setting-sources ""` keeps the user's hooks/plugins/MCP out of one-shot runs
  (the user has TTS + notification hooks in `~/.claude/settings.json`); `none` uses `--system-prompt` +
  `--tools ""` (skips the big coding system prompt); `read` uses `--permission-mode plan` + read-only tools.
- **codex**: `exec` reads the prompt from stdin with `-`; `--search` is NOT an `exec` flag — use
  `-c web_search="live"`; `--full-auto` was removed; `-s read-only|workspace-write`; `--ephemeral`.
- **agy** (Antigravity, replaces Gemini CLI — personal Google accounts get `IneligibleTierError` there;
  legacy `gemini` participants are migrated to `agy` in `chatStore.migrateChat`): argv prompt; `--mode plan` produces "implementation plans" instead of answers and
  `--sandbox` replaces cwd with a scratch dir, so neither is used; `--add-dir <cwd>` for read/write.
- **copilot**: argv prompt, `-s` silent; on this machine every model returned "not supported" (CLI/auth
  issue, not ours). Read = `--deny-tool shell --deny-tool write --allow-all-urls`.
- **kimi**: ignores stdin → argv prompt (20k transcript budget); `--plan` cannot be combined with `-p`;
  output starts with `• ` which we strip.
- **opencode**: `run` reads stdin; `--agent plan` is the read-only agent; stderr carries a banner.
- Windows argv limit is ~32k chars: argv-bound providers get a 20k-char transcript budget.

## Smoke recipe
Create a chat with one participant per CLI at access `none`, send "Reply with exactly: PONG", open the
Debug panel: every run should be `finished` with the exact command line shown. Then repeat at `read` with a
working directory and ask "list the files in your working directory" to confirm tools work.

## Conventions
- English UI strings; Polish is fine in commit messages/docs if the user writes Polish.
- Keep `shared/` as the single source of truth; never duplicate types in `src/` or `electron/`.
- Prefer small, plain functions over classes except the three stateful services (store, agents, mentions).
