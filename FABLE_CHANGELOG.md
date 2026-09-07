# FABLE_CHANGELOG — modernizacja „Rozmowy w Toku” (2026-09-07)

Raport z jednej sesji: co zastałam, co zmieniłam, co zweryfikowałam i co zostało do zrobienia.
Wszystko poniżej jest zakomitowane na `main` (na Twoją prośbę po przejrzeniu).

## TL;DR

- Aplikacja działa na aktualnych wersjach CLI. Pięć z sześciu providerów przetestowane end-to-end
  przez prawdziwy kod aplikacji (claude, codex, opencode, kimi, agy) w trybach „bez narzędzi” i
  „odczyt plików + web”. Fan-out przez `@everyone` działa.
- Stack podniesiony: Electron 30 → 44, Vite 5 → 8, Tailwind 3 → 4, electron-builder 24 → 26.
  Wyrzucone shadcn/Radix/clsx/tailwind-merge/postcss/autoprefixer. Zależności w lockfile: 722 → 567
  pakietów. Build: ~21 s → ~1,3 s.
- Nowy model dostępu per uczestnik: `none` / `read` / `write` zamiast bool „roaming”. Agent z `read`
  czyta pliki z katalogu roboczego czatu i szuka w sieci. Stare czaty migrują się same przy odczycie.
- Nowe rzeczy w UI: katalog roboczy czatu (i per agent), model per agent z podpowiedziami,
  przycisk **Ask everyone**, **Stop** (zabija drzewo procesów), usuwanie czatu, kopiowanie
  wiadomości, auto-otwieranie ostatniego czatu, statusy „running” na żywo.
- Token efficiency: Claude bez systemowego promptu kodowania w trybie `none`, bez hooków/pluginów
  użytkownika, bez persystencji sesji; transkrypt przycinany na granicach wiadomości z budżetem
  znaków; timeouty zależne od poziomu dostępu.
- Nowe `CLAUDE.md` i `README.md`, nowe zrzuty ekranu, `PLAN.md` usunięty.

## Co zastałam

- Repo nie budowało się z aktualnym daisyUI (5.7 wymaga Tailwind 4; był Tailwind 3 → lightningcss
  wywalał się na `.carousel: [object Object]`).
- Flagi CLI były nieaktualne: `codex --full-auto` nie istnieje, `gemini` na koncie osobistym rzuca
  `IneligibleTierError` (Google przeniósł konta osobiste do Antigravity), `copilot` nie było wcale.
- Windows: Node nie spawnuje `.cmd` bez shella (EINVAL) — stary kod używał `shell: true`, co psuło
  cytowanie długich promptów i uniemożliwiało zabicie procesu potomnego.
- Sporo martwego kodu: 10 komponentów shadcn używanych w 2 miejscach, dwa prawie identyczne dialogi
  (New/Edit), `lib/utils.ts`, `lib/color.ts`, svg-i z szablonu, `components.json`, `PLAN.md`,
  `dist-electron/` w repo.

## Weryfikacja CLI (Windows, 2026-09-07)

| CLI | wersja | tryb `none` | tryb `read` (pliki + web) | uwagi |
| --- | --- | --- | --- | --- |
| claude | 2.1.263 | ✅ | ✅ (Glob/Read + WebSearch) | `--setting-sources ""` odcina Twoje hooki TTS i notyfikacje |
| codex | 0.153.4 | ✅ | ✅ (`exec_command` w sandboxie read-only) | `--search` nie jest flagą `exec`; działa `-c web_search="live"` |
| opencode | aktualny | ✅ | ✅ (agent `plan`) | banner na stderr ignorowany |
| kimi | 0.34.0 | ✅ | ✅ (Bash `ls`) | ignoruje stdin → prompt w argv; `--plan` gryzie się z `-p` |
| agy (Antigravity) | 1.1.17 | ✅ | ✅ (`list_dir`) | `--sandbox` podmienia cwd na scratch, `--mode plan` zwraca „plan implementacji” zamiast odpowiedzi — oba wyłączone |
| gemini | 0.49.0 | ❌ auth | ❌ auth | `IneligibleTierError` na koncie osobistym; **provider usunięty**, stare czaty migrują na `agy` |
| copilot | aktualny | ❌ | ❌ | każdy model zwraca „requested model is not supported” — problem CLI/konta, nie nasz; flagi ustawione wg `copilot --help` |

Testy: `.code/harness/e2e.ts` (gitignored) importuje `ChatStore`, `AgentService`, `MentionEngine`
z prawdziwego kodu, tworzy czat w tymczasowym userData i odpala agentów. Wyniki „PONG from X”
dla wszystkich pięciu, listing plików katalogu roboczego dla wszystkich pięciu, `@everyone` → trzy
równoległe odpowiedzi.

## Zmiany w zależnościach

| | było | jest |
| --- | --- | --- |
| electron | 30 | 44 |
| vite | 5 | 8 |
| vite-plugin-electron / -renderer | 0.28 / 0.14 | 1.1 / 1.0 |
| @vitejs/plugin-react | 4 | 6 |
| tailwindcss | 3.4 + postcss + autoprefixer + tailwindcss-animate | 4.3 przez `@tailwindcss/vite` |
| daisyui | 5.5 (nie budowało się) | 5.7 |
| electron-builder | 24 | 26 |
| usunięte | 6× @radix-ui/*, class-variance-authority, clsx, tailwind-merge | — |

Usunięte pliki: `components.json`, `postcss.config.js`, `tailwind.config.js`, `PLAN.md`,
`public/vite.svg`, `public/electron-vite.animate.svg`, `src/assets/react.svg`,
`src/components/ui/*` (10 plików), `NewChatDialog.tsx`, `EditChatDialog.tsx`, `src/lib/utils.ts`,
`src/lib/color.ts`, `dist-electron/*` z indeksu gita. Ikona: `public/icon.svg`.

## Model danych (`shared/`)

- `Participant.access: 'none' | 'read' | 'write'` zastępuje `roaming: {enabled, workspaceDir}`.
  `Participant.model?` i `Participant.workspaceDir?` (override katalogu), `Chat.workspaceDir?`.
- `MessageMeta` ma `provider`, `model`, `durationMs`, `error` — widać to w bąbelku i w Debug.
- `AgentRunStatus` + `'cancelled'`; nowe zdarzenie `AgentRunStatusEvent` (running/finished/error).
- `shared/providers.ts`: jeden rejestr providerów (etykieta, komenda, lista modeli, hint, notka)
  używany przez UI i main. Modele: claude `fable/opus/sonnet/haiku`; codex `gpt-6-astra`,
  `gpt-5.6-luna/sol/terra`, `gpt-5.5`, `gpt-5.4-mini`; kimi `kimi-for-coding(-highspeed)`, `k3`,
  `k3-256k`; opencode `opencode/deepseek-v4-pro` itd.; copilot wg `--help`.
- Migracja: `chatStore.migrateChat` mapuje stare `roaming` na `access`/`workspaceDir` przy odczycie,
  nadaje brakujące `handle`, zapis atomowy (`writeTextFileAtomic`).

## Main process

- `providers/providers.ts` — cała macierz flag w jednym miejscu (`buildProviderCommand`):
  - claude: prompt na stdin, `--no-session-persistence`, `--setting-sources ""`; `none` →
    `--system-prompt` + `--tools ""` (bez wielkiego promptu kodowania); `read` →
    `--permission-mode plan --tools Read,Glob,Grep,WebSearch,WebFetch`; `write` →
    `--dangerously-skip-permissions`.
  - codex: `exec --ephemeral --skip-git-repo-check --color never -C <cwd> -s read-only|workspace-write
    -c web_search="live"|"disabled" -` (prompt na stdin).
  - agy: `-p <prompt> --output-format text --disable-slash-commands`, `--add-dir <cwd>` dla read/write,
    `--dangerously-skip-permissions` dla write.
  - copilot: `-p <prompt> -s --no-ask-user --no-auto-update`; read = `--deny-tool shell --deny-tool
    write --allow-all-urls`; none dodatkowo `--deny-tool url`; write = `--yolo`.
  - kimi: `-p <prompt> --output-format text`, write `--auto`; usuwane wiodące `• `.
  - opencode: `run --dir <cwd>`, `--agent plan` poza write (`--dangerously-skip-permissions`).
  - Budżet transkryptu: 60k znaków dla providerów na stdin, 20k dla argv (limit ~32k argv na Windows).
  - Timeouty: none 3 min, read 7 min, write 15 min.
- `providers/runProcess.ts` — spawn bez shella, stdin, timeout, `cancel()`; na Windows `taskkill /T /F`.
- `util/resolveCommand.ts` — szuka w PATH, woli `.exe`, a npm-owe shimy `.cmd` rozpakowuje do
  `node <script.js>` (regex na `%dp0%`). Dzięki temu długie prompty nie przechodzą przez cmd.exe.
- `agents/prompt.ts` — `{system, user}`: roster z personą (do 160 znaków), reguły dostępu, transkrypt
  przycinany na granicy wiadomości z notką „(N earlier messages omitted)”.
- `agents/agentService.ts` — klasa z mapą uruchomionych procesów, `cancelChat`, statusy na żywo,
  `meta.durationMs/model/error`, katalog roboczy: uczestnik → czat → `<userData>/…/<chat>/workspace`.
- `mentions/` — parser i engine uproszczone: max 3 rundy, równolegle w rundzie, kolejka per czat,
  odpowiedzi z błędem nie wywołują kolejnej rundy.
- `ipc/registerIpc.ts` — nowe kanały `ChatsDelete`, `AgentsCancel`, `ProvidersCheck`,
  `DialogPickDirectory`; broadcast do wszystkich okien.
- `main.ts` — CSP w produkcji, `setWindowOpenHandler → shell.openExternal`, hooki dla agentów/CI:
  `RWT_USER_DATA=<dir>`, `RWT_SCREENSHOT=<png>` (+ `RWT_SCREENSHOT_JS=<js>` wykonywany przed
  zrzutem; loguje konsolę renderera).

## Renderer (`src/`)

- daisyUI 5 bez warstwy shadcn. Jeden `ChatDialog` (create/edit) + `ParticipantEditor`.
- `ChatView`: katalog roboczy w nagłówku, chipy uczestników z poziomem dostępu i spinnerem gdy agent
  pracuje, **Ask everyone**, **Stop**, **Delete chat**, Debug jako panel boczny.
- `MessageBubble` zmemoizowany; markdown przez react-markdown + remark-gfm; kopiowanie, usuwanie,
  czas trwania i model w nagłówku bąbelka.
- Auto-otwieranie ostatniego czatu (`localStorage.lastChatId`), motyw jasny/ciemny.
- Debug panel sterowany zdarzeniami (bez odpytywania co sekundę).
- Poprawki po zrzutach ekranu: podpowiedzi w edytorze nie nachodzą na siebie (daisyUI `.label`
  ma `white-space: nowrap`), przyciemnienie tła modala (Chromium w Electronie 44 nie maluje
  `oklch()` z daisyUI — nadpisane zwykłym `rgb()` w `index.css`).

## Dokumentacja

- `CLAUDE.md` — stack, mapa plików, komendy, poziomy dostępu, **gotchas per CLI**, przepis na smoke test.
- `README.md` — tabela dostępu, przypadki użycia, wymagania (z notką o Antigravity), quick start,
  dane, troubleshooting. Nowe `ss1.png` (ciemny, trzy agenty weryfikują odpowiedź) i `ss2.png`
  (jasny, edycja uczestników); stare 1,8 MB → ~160 KB i ~110 KB.

## Czego nie zrobiłam / co zostaje

- **copilot** nieprzetestowany end-to-end (każdy model „not supported” po stronie CLI). Flagi
  ustawione wg `--help`, więc przy działającym koncie powinien ruszyć; gdyby nie, Debug panel pokaże
  dokładną komendę.
- **gemini** usunięty na Twoją prośbę: Antigravity (`agy`) daje te same modele Gemini (plus Claude
  i GPT-OSS wg `agy models`); uczestnicy typu `gemini` w starych czatach są przepisywani na `agy`
  przy odczycie.
- Brak testów jednostkowych (nie było ich wcześniej). Harness e2e żyje w gitignored `.code/harness/`;
  jeśli chcesz go w repo, przenieś do `scripts/` — jest samowystarczalny.
- `.code/userdata/` zawiera czat użyty do zrzutów; jest w `.gitignore`, można skasować.
- Pomysły na później: streaming stdout do bąbelka (dziś odpowiedź pojawia się po zakończeniu
  procesu), eksport czatu do Markdown, „werdykt” — jedno kliknięcie, które prosi wybranego agenta o
  podsumowanie rozbieżności między odpowiedziami pozostałych.
