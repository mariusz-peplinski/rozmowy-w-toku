// DEV ONLY: `npm run dev:browser` serves the renderer in a plain browser with the fake `window.api` from
// dev/mock-api.ts, for styling work and screenshots without Electron or agent CLIs. The plugin applies to
// `serve` only, and `npm run build` / `npm run package` use vite.config.ts, so the mock never ships.
import { defineConfig, type Plugin } from 'vite'
import path from 'node:path'
import react from '@vitejs/plugin-react'

const injectMock: Plugin = {
  name: 'rwt-dev-mock-api',
  apply: 'serve',
  transformIndexHtml: () => [
    // A classic script first in <head>: the URL's theme/legacy/chat values reach localStorage before
    // public/theme-boot.js restores the theme.
    { tag: 'script', attrs: { src: '/dev/url-storage.js' }, injectTo: 'head-prepend' },
    // Module scripts run in document order, so this one sets window.api before src/main.tsx starts.
    { tag: 'script', attrs: { type: 'module', src: '/dev/mock-api.ts' }, injectTo: 'head' },
  ],
}

export default defineConfig({
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
  },
  plugins: [react(), injectMock],
  server: { port: 5199, strictPort: true, host: '127.0.0.1' },
})
