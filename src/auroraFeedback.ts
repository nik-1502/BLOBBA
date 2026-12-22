/** A short, clipped light pulse that survives a view being re-rendered.
 *  No input interception, extra delay, layout mutation or feedback in other themes.
 */
export function installAuroraFeedback() {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  document.addEventListener('click', (event) => {
    if (document.documentElement.dataset.themeChoice !== 'aurora' || reduced.matches) return
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>(
      'button:not(:disabled), .theme-settings-option, .sound-toggle, [role="button"]'
    ) : null
    if (!target || !target.closest('#app') || target.getAttribute('aria-disabled') === 'true'
      || target.matches('.klatschen-circle-slot, .klatschen-circle-copy, .klatschen-draw-button')) return
    // Native label clicks may also synthesize an input click.
    if (event.target instanceof HTMLInputElement && target.matches('label')) return
    const rect = target.getBoundingClientRect()
    if (rect.width < 10 || rect.height < 10) return
    const x = event.detail ? Math.max(0, Math.min(rect.width, event.clientX - rect.left)) : rect.width / 2
    const y = event.detail ? Math.max(0, Math.min(rect.height, event.clientY - rect.top)) : rect.height / 2
    const pulse = document.createElement('span')
    pulse.className = 'aurora-feedback'
    pulse.setAttribute('aria-hidden', 'true')
    Object.assign(pulse.style, {
      left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px', height: rect.height + 'px',
      borderRadius: getComputedStyle(target).borderRadius
    })
    pulse.style.setProperty('--pulse-x', x + 'px')
    pulse.style.setProperty('--pulse-y', y + 'px')
    document.body.append(pulse)
    window.setTimeout(() => pulse.remove(), 480)
  }, { capture: true, passive: true })
}
