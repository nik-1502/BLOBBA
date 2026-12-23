/** Four-way spatial navigation for a TV remote. Rectangles, not DOM order,
 * determine directional moves. Native editable fields retain their keyboard. */
export type Direction = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight'
export type NavRect = { left: number; top: number; right: number; bottom: number }

export function directionalTarget(origin: NavRect, candidates: NavRect[], direction: Direction): number {
  const horizontal = direction === 'ArrowLeft' || direction === 'ArrowRight'
  const forward = direction === 'ArrowRight' || direction === 'ArrowDown'
  const axis = (r: NavRect) => horizontal ? [r.left, r.right] : [r.top, r.bottom]
  const cross = (r: NavRect) => horizontal ? [r.top, r.bottom] : [r.left, r.right]
  const [a, b] = axis(origin), [c, d] = cross(origin)
  let best = -1, bestScore = Infinity, bestInBeam = false
  candidates.forEach((rect, index) => {
    const [e, f] = axis(rect), [g, h] = cross(rect)
    const advance = ((e + f) - (a + b)) / 2 * (forward ? 1 : -1)
    if (advance <= 2) return
    const crossGap = Math.max(0, g - d, c - h)
    const crossCenter = Math.abs((g + h - c - d) / 2)
    // Reject extreme diagonals, rather than wrapping at a screen boundary.
    if (crossGap > advance * 1.65 + 12) return
    const mainGap = Math.max(0, forward ? e - b : a - f)
    const overlap = Math.min(d,h) - Math.max(c,g)
    const inBeam = overlap >= Math.min(d-c,h-g) * .22
    const score = mainGap + advance * .15 + crossGap * 2.8 + crossCenter * .72
    if ((inBeam && !bestInBeam) || inBeam === bestInBeam && score < bestScore) {
      bestScore = score; best = index; bestInBeam = inBeam
    }
  })
  return best
}

export function isTvBrowser(agent: string = navigator.userAgent) {
  return /webos|web0s|netcast|smart[- ]?tv|hbbtv|tizen/i.test(agent)
}

const selector = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button][tabindex]'
const editingSelector = 'input:not([type=checkbox],[type=radio],[type=button],[type=submit],[type=reset],[type=hidden]),textarea,select,[contenteditable=true]'
const busActionSelector = '#busfahrer-game .game-stage button'
const gameActionSelector = '.klatschen-draw-button,.klatschen-next-button,.klatschen-detective-open,' + busActionSelector
const overlaySelector = '[aria-modal=true],.card-name-dialog-backdrop'
const directions: Direction[] = ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight']
const keyNames: Record<number, string> = {37:'ArrowLeft',38:'ArrowUp',39:'ArrowRight',40:'ArrowDown',13:'Enter',461:'Escape'}

function region(el: HTMLElement): HTMLElement {
  if (el.matches('input[type=checkbox],input[type=radio]')) return el.closest('label') ?? el
  if (el.matches('input[type=search]')) return el.closest<HTMLElement>('.game-search') ?? el
  return el
}
function visible(el: HTMLElement) {
  if (el.closest('[hidden],[inert],[aria-hidden=true]')) return false
  const style = getComputedStyle(el)
  return style.visibility === 'visible' && style.display !== 'none' && el.getClientRects().length > 0
    && el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0
}
function identity(el: HTMLElement) {
  if (el.id) return '#' + el.id
  return [el.tagName, ...Array.from(el.attributes).filter(a => a.name.startsWith('data-') && !a.name.startsWith('data-tv')).map(a => a.name + '=' + a.value), el.getAttribute('name'), el.getAttribute('value'), el.getAttribute('aria-label'), el.getAttribute('href'), el.textContent?.trim().slice(0,80)].join('|')
}
function getScope(app: HTMLElement) {
  const overlays = Array.from(app.querySelectorAll<HTMLElement>(overlaySelector)).filter(visible)
  // Inner dialogs (avatar picker, saved preset name) outrank their parent.
  return overlays[overlays.length - 1] ?? app
}
function choices(scope: HTMLElement) {
  return Array.from(scope.querySelectorAll<HTMLElement>(selector)).filter(el =>
    !el.matches(':disabled,[aria-disabled=true]') && visible(region(el)) &&
    !el.closest('.klatschen-drawn-back,[data-tv-ignore]') &&
    !(el.closest('.klatschen-drawn-front') && !el.closest('.klatschen-drawn-inner.is-settled')))
}
function primary(scope: HTMLElement, list: HTMLElement[]): HTMLElement | undefined {
  // Playing should never require moving across the entire screen every turn.
  if (scope.id === 'app') {
    for (const match of ['[data-klatschen-action=detective-open]','.klatschen-next-button','[data-klatschen-action=draw]','.player-turn-actions .game-button.primary',busActionSelector]) {
      const control = list.find(el => el.matches(match))
      if (control) return control
    }
    if (scope.querySelector('.klatschen-draw-button:disabled,.klatschen-next-button:disabled:not([data-klatschen-action=wait]),#busfahrer-game .game-stage button:disabled')) return undefined
  }
  return list.find(el => el.matches('[data-leave-cancel],[data-blobben-cancel]')) ?? list[0]
}

/** The browser owns its toolbar. Request fullscreen only from a real remote
 * gesture, and never capture that gesture or re-enter after a manual exit. */
function installTvFullscreen() {
  const root = document.documentElement as HTMLElement & {webkitRequestFullscreen?: () => void | Promise<void>; webkitRequestFullScreen?: () => void | Promise<void>}
  const doc = document as Document & {webkitFullscreenElement?: Element; webkitCurrentFullScreenElement?: Element}
  const request = root.requestFullscreen ?? root.webkitRequestFullscreen ?? root.webkitRequestFullScreen
  if (typeof request !== 'function') return
  const tried = new Set<string>()
  let requesting = false
  let entered = false
  const fullscreen = () => Boolean(doc.fullscreenElement || doc.webkitFullscreenElement || doc.webkitCurrentFullScreenElement)
  const onChange = () => { if (fullscreen()) entered = true }
  doc.addEventListener('fullscreenchange', onChange)
  doc.addEventListener('webkitfullscreenchange', onChange)
  const attempt = (kind: string) => {
    if (fullscreen()) { entered = true; return }
    if (entered || requesting || tried.has(kind)) return
    tried.add(kind)
    requesting = true
    try {
      void Promise.resolve(request.call(root)).then(() => { if (fullscreen()) entered = true }, () => {}).finally(() => { requesting = false })
    } catch { requesting = false }
  }
  window.addEventListener('keydown', event => {
    const key = event.key && event.key !== 'Unidentified' ? event.key : keyNames[event.keyCode]
    if (event.isTrusted && !event.repeat && key && (directions.includes(key as Direction) || key === 'Enter')) {
      // Text entry and the native voice keyboard must remain undisturbed.
      if (!(document.activeElement instanceof HTMLElement && document.activeElement.matches(editingSelector))) attempt('remote')
    }
  }, true)
  window.addEventListener('click', event => { if (event.isTrusted && !(event.target instanceof Element && event.target.closest(editingSelector))) attempt('pointer') }, true)
  if (navigator.userActivation?.isActive) attempt('launch')
}

export function installTvNavigation(app: HTMLElement) {
  if (!isTvBrowser()) return
  document.documentElement.dataset.tv = 'true'
  installTvFullscreen()
  // Ask the browser for page focus and establish a focusable root immediately.
  // Some TVs reserve the browser's own chrome until a physical interaction.
  app.tabIndex = -1
  try { window.focus(); app.focus({preventScroll:true}) } catch { /* browser controls native focus */ }
  let selected: HTMLElement | null = null
  let marker: HTMLElement | null = null
  let previousIdentity = '', previousRoute = '', previousScope: HTMLElement | null = null
  let actionIntent = false
  let editing: HTMLElement | null = null
  let keyboardVisible = false
  let reordering = false
  let scheduled = 0

  function clearMarker() { marker?.removeAttribute('data-tv-focus'); marker = null }
  function select(el: HTMLElement, scroll = true) {
    clearMarker()
    selected = el
    actionIntent = el.matches(gameActionSelector)
    previousIdentity = identity(el)
    marker = region(el)
    marker.dataset.tvFocus = reordering ? 'reorder' : 'true'
    // Focusing a webOS input immediately opens its system keyboard. First
    // visually select it; only OK will actually focus the editable field.
    if (el.matches(editingSelector)) {
      if (document.activeElement !== el && document.activeElement instanceof HTMLElement) document.activeElement.blur()
    } else if (!el.matches('input[type=checkbox],input[type=radio]')) {
      el.focus({preventScroll: true})
    } else if (document.activeElement !== el && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
    if (scroll) marker.scrollIntoView({block:'nearest',inline:'nearest',behavior:'auto'})
  }
  function restore() {
    scheduled = 0
    if (editing?.isConnected && document.activeElement === editing) return
    if (editing && !editing.isConnected) editing = null
    const scope = getScope(app), list = choices(scope), route = location.hash
    const sameView = route === previousRoute && scope === previousScope
    if (sameView && selected?.isConnected && list.includes(selected)) {
      if (marker !== region(selected) || !marker?.hasAttribute('data-tv-focus')) select(selected, false)
      return
    }
    reordering = false
    const actual = document.activeElement
    const active = actual instanceof HTMLElement && list.includes(actual) ? actual : null
    const gameAction = sameView && actionIntent
    const replacement = gameAction ? list.find(el => el.matches(gameActionSelector)) : null
    if (gameAction && !replacement && scope.querySelector('#klatschen-game,#busfahrer-game')) {
      // The next action is briefly disabled while the draw animation runs.
      // Keep the intended selection rather than sending the cursor to Exit.
      clearMarker(); return
    }
    const candidate = replacement ?? active ?? (sameView ? list.find(el => identity(el) === previousIdentity) : null) ?? primary(scope, list)
    previousRoute = route; previousScope = scope
    if (candidate) {
      if (candidate === active && candidate.matches(editingSelector)) editing = candidate
      select(candidate, false)
    } else { clearMarker(); selected = null; actionIntent = false }
  }
  function schedule() { if (!scheduled) scheduled = requestAnimationFrame(restore) }
  const observer = new MutationObserver(schedule)
  observer.observe(app, {subtree:true, childList:true, attributes:true, attributeFilter:['disabled','aria-disabled','hidden','aria-hidden','class','data-tv-focus']})
  window.addEventListener('hashchange', schedule)
  window.addEventListener('focus', schedule)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule() })
  app.addEventListener('transitionend', schedule)
  app.addEventListener('animationend', schedule)
  document.addEventListener('keyboardStateChange', event => {
    const detail = (event as CustomEvent<{visibility?: boolean}>).detail
    keyboardVisible = Boolean(detail?.visibility)
    // LG briefly reports the keyboard hidden before showing the voice UI.
    // Never blur on this event; keep dictated text attached to its input.
  })
  document.addEventListener('focusin', event => {
    const el = event.target
    if (!(el instanceof HTMLElement) || !app.contains(el) || !el.matches(selector)) return
    if (el.matches(editingSelector)) editing = el
    else if (editing !== el) editing = null
    if (region(el) !== marker) {
      clearMarker(); selected = el; previousIdentity = identity(el); actionIntent = el.matches(gameActionSelector)
      marker = region(el); marker.dataset.tvFocus = 'true'
    }
  })
  document.addEventListener('focusout', event => {
    if (event.target === editing) { editing = null; schedule() }
  })
  // Pointer mode and remote mode can be used interchangeably.
  app.addEventListener('pointerdown', event => {
    const el = event.target instanceof Element ? event.target.closest<HTMLElement>(selector) : null
    if (el && choices(getScope(app)).includes(el)) {
      reordering = false; clearMarker(); selected = el; previousIdentity = identity(el); actionIntent = el.matches(gameActionSelector)
      marker = region(el); marker.dataset.tvFocus = 'true'
    }
  })
  document.addEventListener('keydown', event => {
    const key = event.key && event.key !== 'Unidentified' ? event.key : keyNames[event.keyCode]
    if (!key || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return
    if (keyboardVisible) return
    if (editing && document.activeElement === editing) {
      // Text, selection, the LG dictation UI and IME remain native.
      const text = editing.matches('input:not([type=range]),textarea')
      if (key === 'Escape' || key === 'Enter' && (text || editing.matches('input[type=range]'))) {
        event.preventDefault(); event.stopPropagation(); const el = editing; editing = null; el.blur(); select(el)
        return
      }
      if (!text || !directions.includes(key as Direction)) return
      // An explicit D-pad press after the native keyboard closes returns to
      // spatial navigation. No automatic blur during speech input.
      const el = editing; editing = null; el.blur(); select(el, false)
    }
    if (!directions.includes(key as Direction) && key !== 'Enter') return
    event.preventDefault(); event.stopPropagation()
    restore()
    const scope = getScope(app), list = choices(scope)
    if (!selected || !list.includes(selected)) {
      // A deliberate direction press can still reach a header while waiting
      // on another online player. Never activate an unrelated button on OK.
      if (key !== 'Enter' && list[0]) select(list[0]);
      return
    }
    if (key === 'Enter') {
      if (event.repeat) return
      if (selected.matches('[data-player-reorder]')) {
        reordering = !reordering; select(selected); return
      }
      if (selected.matches(editingSelector)) {
        editing = selected; selected.focus();
        if (selected instanceof HTMLSelectElement) { try { selected.showPicker?.() } catch { /* native select fallback */ } }
        return
      }
      selected.click(); schedule(); return
    }
    if (reordering && selected.matches('[data-player-reorder]')) {
      if (key === 'ArrowUp' || key === 'ArrowDown') {
        // Existing reorder handler is keyboard accessible. Dispatch only
        // locally so it doesn't re-enter this document-level remote handler.
        selected.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:false,cancelable:true}))
        selected.scrollIntoView({block:'nearest'})
        return
      }
      reordering = false; select(selected)
    }
    // Spion places its task button inside the card and the next button
    // outside it. On TV those controls can occupy different columns, so
    // spatial scoring alone can skip the task and jump to the header.
    const cardScreen = selected.closest('.klatschen-card-screen')
    if (cardScreen && scope.id === 'app') {
      const targetSelector = key === 'ArrowUp' && selected.matches('.klatschen-next-button')
        ? '[data-klatschen-action="detective-open"]'
        : key === 'ArrowDown' && selected.matches('[data-klatschen-action="detective-open"]')
          ? '.klatschen-next-button'
          : null
      const target = targetSelector && list.find(el => cardScreen.contains(el) && el.matches(targetSelector))
      if (target) { select(target); return }
    }
    const others = list.filter(el => el !== selected)
    const index = directionalTarget(region(selected).getBoundingClientRect(), others.map(el => region(el).getBoundingClientRect()), key as Direction)
    if (index >= 0) select(others[index]!)
  }, true)
  schedule()
  window.addEventListener('pageshow', () => {
    if (!editing && !app.contains(document.activeElement)) {
      try { window.focus(); app.focus({preventScroll:true}) } catch { /* native focus remains browser-owned */ }
    }
    schedule()
  })
  window.setTimeout(schedule, 250)
  window.setTimeout(schedule, 800)
}
