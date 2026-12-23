export type AppTheme = 'light' | 'neon' | 'neon-new' | 'green' | 'aurora'

export const WEB_APP_THEME_KEY = 'blobba.theme.webapp.v1'
export const DEFAULT_THEME: AppTheme = 'aurora'

export function isStandaloneApp() {
  return window.matchMedia('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

export function loadInitialTheme(): AppTheme {
  try {
    const saved = localStorage.getItem(WEB_APP_THEME_KEY)
    // Keep the retired themes' implementation available, but reopen users on
    // the selectable dark theme so no hidden theme remains active by default.
    if (saved === 'light' || saved === 'neon-new') return 'neon'
    return saved === 'neon' || saved === 'green' || saved === 'aurora' ? saved : DEFAULT_THEME
  } catch {
    return DEFAULT_THEME
  }
}

export function saveWebAppTheme(theme: AppTheme) {
  try {
    localStorage.setItem(WEB_APP_THEME_KEY, theme)
  } catch {
    // The selection remains active in memory if storage is unavailable.
  }
}
