import { app, BrowserWindow, session, shell } from 'electron'
import { theme } from 'magik-design-system/tokens/tokens.json'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import fs from 'node:fs/promises'
import { ChatStore } from './main/store/chatStore'
import { registerIpcHandlers } from './main/ipc/registerIpc'
import { initializeProcessPath } from './main/util/pathEnv'
import { chatsRootDir } from './main/data/paths'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const APP_ROOT = path.join(__dirname, '..')
const DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']
const RENDERER_DIST = path.join(APP_ROOT, 'dist')
const PUBLIC_DIR = DEV_SERVER_URL ? path.join(APP_ROOT, 'public') : RENDERER_DIST

function createWindow() {
  const win = new BrowserWindow({
    width: 1500,
    height: 1000,
    minWidth: 960,
    minHeight: 640,
    // Magik's frame colour (dark is the default theme), so nothing flashes before the CSS loads.
    backgroundColor: theme['dark-cool']['mg-frame'],
    show: false,
    // Electron cannot load an SVG as a window icon (nativeImage stays empty), so this is the PNG made from icon.svg.
    icon: path.join(PUBLIC_DIR, 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  win.once('ready-to-show', () => win.show())
  // Links in agent replies open in the system browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url).catch(() => undefined)
    return { action: 'deny' }
  })
  if (DEV_SERVER_URL) win.loadURL(DEV_SERVER_URL)
  else win.loadFile(path.join(RENDERER_DIST, 'index.html'))

  // Headless check for CI/agents: RWT_SCREENSHOT=<file.png> captures the window and quits;
  // RWT_SCREENSHOT_JS=<js> runs in the page first (e.g. to open a dialog or switch theme).
  const shot = process.env['RWT_SCREENSHOT']
  if (shot) {
    win.webContents.on('console-message', (e) => console.log(`[renderer:${e.level}] ${e.message}`))
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        const js = process.env['RWT_SCREENSHOT_JS']
        if (js) await win.webContents.executeJavaScript(js)
        await new Promise((r) => setTimeout(r, 800))
        await fs.writeFile(shot, (await win.webContents.capturePage()).toPNG())
        app.quit()
      }, 2500)
    })
  }
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})

// Isolated data dir for tests/agents, e.g. RWT_USER_DATA=C:/tmp/rwt-test.
if (process.env['RWT_USER_DATA']) app.setPath('userData', process.env['RWT_USER_DATA'])

app.whenReady().then(async () => {
  // Packaged GUI apps can start with a minimal PATH (especially on macOS); normalize it before spawning CLIs.
  await initializeProcessPath()

  if (!DEV_SERVER_URL) {
    session.defaultSession.webRequest.onHeadersReceived((details, cb) => {
      cb({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': ["default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:"],
        },
      })
    })
  }

  const chatsRoot = chatsRootDir(app.getPath('userData'))
  const chatStore = new ChatStore(chatsRoot)
  await chatStore.init()
  registerIpcHandlers({ chatStore, chatsRoot })

  createWindow()
})
