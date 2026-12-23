/** GitHub Pages serves immutable hashed assets; this lightweight manifest
 * checks a stable URL independently of the browser's cached HTML. */
export function shouldReloadVersion(current: string, remote: unknown, attempted: string | null, hash: string): remote is string {
  return typeof remote === 'string' && /^[a-f0-9]{16,64}$/.test(remote) &&
    remote !== current && remote !== attempted && (hash === '' || hash === '#' || hash === '#klatschen' || hash === '#busfahrer' || /^#(?:klatschen|busfahrer)-online\?invite=/.test(hash))
}

export function installAppUpdates(options: { coldOnly: boolean; prepareReload: () => boolean }) {
  const current = document.querySelector<HTMLMetaElement>('meta[name="blobba-build"]')?.content
  if (!current) return // dev server: no versioned release
  let pending: string | null = null
  let lastCheck = 0
  let checking = false
  let retries = 0
  let retryTimer: number | undefined
  let attempted: string | null = null
  try { attempted = sessionStorage.getItem('blobba.update-attempt') } catch { /* restricted storage */ }
  // Also recognize the cache-busting URL across app processes, and never
  // repeatedly reload if a device receives stale HTML from its proxy.
  attempted ??= new URL(location.href).searchParams.get('blobbaVersion')
  function applyPending() {
    if (document.hidden || !shouldReloadVersion(current!, pending, attempted, location.hash)) return
    if (!options.prepareReload()) {
      // Only retry a check already performed at startup/resume, so an
      // in-flight online write has time to finish. Never reload while hidden.
      if (retryTimer === undefined && retries++ < 12 && !document.hidden) {
        retryTimer = window.setTimeout(() => { retryTimer = undefined; applyPending() }, 500)
      }
      return
    }
    const target = new URL(location.href)
    target.searchParams.set('blobbaVersion', pending)
    attempted = pending
    try { sessionStorage.setItem('blobba.update-attempt', pending) } catch { /* URL guard still works */ }
    location.replace(target.href)
  }
  async function check(force = false) {
    if (checking || (!force && Date.now() - lastCheck < 1500)) return
    checking = true; lastCheck = Date.now()
    try {
      const url = new URL('./version.json', document.baseURI)
      url.searchParams.set('_', String(Date.now()))
      const response = await fetch(url.href, {cache:'no-store', credentials:'same-origin'})
      if (!response.ok) return
      const { version } = await response.json() as {version?: unknown}
      if (typeof version === 'string' && /^[a-f0-9]{16,64}$/.test(version) && version !== current) pending = version
      else if (version === current) pending = null
      applyPending()
    } catch { /* Keep the running app usable offline or during deployment. */ }
    finally { checking = false }
  }
  void check(true)
  if (!options.coldOnly) {
    window.addEventListener('pageshow', () => void check())
    window.addEventListener('focus', () => void check())
    document.addEventListener('visibilitychange', () => {if (!document.hidden) void check()})
    window.addEventListener('hashchange', () => {applyPending(); if (!location.hash) void check()})
    window.addEventListener('online', () => void check(true))
  }
}
