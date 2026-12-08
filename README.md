# Rozmowy w Toku

Group chats for your local AI coding CLIs.

Rozmowy w Toku is a small Electron app. You write a message, pick who should answer, and the app runs the
CLIs you already have installed — `claude`, `codex`, `agy` (Antigravity), `copilot`, `kimi`, `opencode` — and shows their replies in one thread. Agents see each other's messages and can `@mention` one
another to trigger follow-up rounds.

Each participant is a CLI type + an optional model + a persona + an **access level**:

| Access | What the CLI may do | Good for |
| --- | --- | --- |
| Chat only | nothing but text (fastest, cheapest) | opinions, brainstorming |
| Read + web | read files in the working directory, search the web | verifying answers, code review |
| Full access | edit files and run commands in the working directory | actually doing the task |

Works well for:
- **cross-checking an answer**: ask once, hit *Ask everyone*, let three different models (or the same model
  three times) verify each other with web search and the real files at hand,
- code reviews with a working directory pointed at your repo,
- consensus-style discussions with one agent as the designated decision maker,
- brainstorming with contrasting personas.

## Screenshots
![Dark mode: three agents verifying an answer](ss1.png)

![Light mode: editing participants](ss2.png)

## Prereqs
- Node.js 22+ and npm.
- At least one supported CLI installed, on your `PATH`, and logged in. Quick check: `claude --version`,
  `codex --version`, `agy --version`, … should all work in a plain terminal.
- Gemini models come through **Antigravity** (`agy`), which is where Google moved personal accounts;
  the old Gemini CLI type is gone and existing chats using it are migrated to Antigravity automatically.

## Quick start
```bash
npm install
npm run dev
```
Create a chat, optionally pick a working directory, add participants, send a message. Click an agent's
button to have it answer, or use `@name` / `@everyone` in your message. The *Debug* panel shows the exact
command line, prompt and output of every run, which is the first place to look when a CLI misbehaves.

## Scripts
- `npm run check` — typecheck + lint
- `npm run dev:browser` — the UI alone in a browser, with sample chats and a fake backend (no CLIs run)
- `npm run build` — renderer + Electron entrypoints
- `npm run package` — installers via electron-builder (`release/`)

## Data
Chats live in Electron's per-app `userData` directory under `data/v1/chats/<chatId>/` as `chat.json` +
`messages.jsonl`. Nothing leaves your machine except what the CLIs themselves send to their providers.

## Troubleshooting
- *Command not found* — the CLI is not on `PATH` for GUI apps. On macOS start the app from a terminal once,
  or install the CLI into `/usr/local/bin`.
- Auth errors — run the CLI in a terminal and log in there first.
- A run hangs — press *Stop*; the whole process tree is killed. Timeouts are 3/7/15 minutes for
  chat only / read / full access.
