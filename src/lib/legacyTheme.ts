// The theme used to live in localStorage under `theme`; magik.js (with data-mg-remember on <html>)
// keeps it under `magik.theme`. Copy the old choice over once. This module must be imported before
// 'magik-design-system', which reads the key as soon as it runs.
try {
  const legacy = localStorage.getItem('theme')
  if (legacy !== null) {
    if (localStorage.getItem('magik.theme') === null && (legacy === 'light' || legacy === 'dark')) {
      localStorage.setItem('magik.theme', legacy)
    }
    localStorage.removeItem('theme')
  }
} catch {
  // storage disabled: magik.js falls back to the default (dark)
}

export {}
