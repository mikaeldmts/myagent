// Classic, same-origin script. Resolve the theme before the splash can paint.
;(() => {
  const key = 'nb_ot_theme'
  const system = window.matchMedia('(prefers-color-scheme: dark)')
  let preference
  try {
    const saved = localStorage.getItem(key)
    if (saved === 'dark' || saved === 'light') preference = saved
  } catch {
    // Storage can be blocked. Keep the choice for the current page.
  }

  function apply() {
    const theme = preference || (system.matches ? 'dark' : 'light')
    const root = document.documentElement
    if (root.dataset.theme) {
      root.dataset.switchingTheme = ''
      requestAnimationFrame(() => requestAnimationFrame(() => delete root.dataset.switchingTheme))
    }
    root.dataset.theme = theme
    document.querySelector('meta[name="color-scheme"]').content = theme
    document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#000000' : '#f8f6ef'
    document.dispatchEvent(new Event('leak-theme-change'))
  }

  window.toggleLeakTheme = () => {
    preference = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
    apply()
    try {
      localStorage.setItem(key, preference)
    } catch {
      // The page already uses the chosen theme.
    }
  }

  apply()
  system.addEventListener?.('change', () => {
    if (!preference) apply()
  })
})()
