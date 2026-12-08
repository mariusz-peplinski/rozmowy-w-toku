// Restores the stored theme before the first paint (magik-design-system docs/install.md, "Theme before the
// first paint"). A plain script loaded from <head>, because the production CSP allows no inline scripts and
// magik.js, imported by the bundle, runs only after the page has painted once.
// It also moves the pre-Magik `theme` key over to `magik.theme`, once, so a light-theme user of an older
// version opens in light too.
try {
  var legacy = localStorage.getItem('theme')
  if (legacy !== null) {
    if (localStorage.getItem('magik.theme') === null && (legacy === 'light' || legacy === 'dark')) {
      localStorage.setItem('magik.theme', legacy)
    }
    localStorage.removeItem('theme')
  }
  var theme = localStorage.getItem('magik.theme')
  var temp = localStorage.getItem('magik.temp')
  if (theme === 'light' || theme === 'dark') document.documentElement.setAttribute('data-theme', theme)
  if (temp === 'warm') document.documentElement.setAttribute('data-mg-temp', 'warm')
} catch (e) {
  // storage disabled: the default theme (dark, cool) applies
}
