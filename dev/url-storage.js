// DEV ONLY (npm run dev:browser). Applies the storage URL parameters of dev/mock-api.ts before anything else
// in <head> runs, so public/theme-boot.js already sees them on the first paint:
//   theme=dark|light    written to magik.theme
//   legacy=light|dark   writes the pre-Magik `theme` key instead (tests the one-time migration)
//   chat=<id>           stored as lastChatId (the chat the app reopens)
try {
  var q = new URLSearchParams(location.search)
  var theme = q.get('theme')
  if (theme === 'light' || theme === 'dark') localStorage.setItem('magik.theme', theme)
  var legacy = q.get('legacy')
  if (legacy === 'light' || legacy === 'dark') {
    localStorage.removeItem('magik.theme')
    localStorage.setItem('theme', legacy)
  }
  var chat = q.get('chat')
  if (chat) localStorage.setItem('lastChatId', chat)
} catch (e) {
  // storage off: the app copes
}
