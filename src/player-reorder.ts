/** Reorder the shared player list without rebuilding its inputs while dragging. */
export function bindPlayerReordering(root: ParentNode, onChange: (ids: string[]) => void) {
  const table = root.querySelector<HTMLElement>('.player-table')
  if (!table || !table.querySelector('[data-player-reorder]')) return
  const rows = () => Array.from(table.querySelectorAll<HTMLElement>(':scope > [data-player-row]'))
  const commit = () => onChange(rows().map((row) => row.dataset.playerRow!))
  const move = (row: HTMLElement, before: HTMLElement | null) => {
    if (before === row || row.nextElementSibling === before) return
    const positions = new Map(rows().filter((item) => item !== row).map((item) => [item, item.getBoundingClientRect().top]))
    table.insertBefore(row, before)
    positions.forEach((top, item) => {
      const offset = top - item.getBoundingClientRect().top
      if (offset && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) item.animate([{ transform: `translateY(${offset}px)` }, { transform: 'translateY(0)' }], { duration: 180, easing: 'ease-out' })
    })
  }
  table.querySelectorAll<HTMLButtonElement>('[data-player-reorder]').forEach((handle) => {
    handle.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
      event.preventDefault()
      const row = handle.closest<HTMLElement>('[data-player-row]')!
      const sibling = event.key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling
      if (!(sibling instanceof HTMLElement)) return
      move(row, event.key === 'ArrowUp' ? sibling : sibling.nextElementSibling as HTMLElement | null)
      commit()
      handle.focus({ preventScroll: true })
    })
    handle.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || handle.disabled) return
      event.preventDefault()
      event.stopPropagation()
      const row = handle.closest<HTMLElement>('[data-player-row]')!
      const originalOrder = rows()
      const startY = event.clientY
      const startTop = row.getBoundingClientRect().top
      handle.classList.add('is-player-held')
      let pointerY = startY
      let frame = 0
      let dragging = false
      const scrollArea = row.closest<HTMLElement>('.player-selection-page')
      const update = () => {
        if (!dragging) return
        const candidates = rows().filter((item) => item !== row)
        const before = candidates.find((item) => pointerY < item.getBoundingClientRect().top + item.getBoundingClientRect().height / 2) ?? null
        move(row, before)
        row.style.transform = `translateY(${pointerY - startY + startTop - row.getBoundingClientRect().top + (parseFloat(row.style.getPropertyValue('--drag-offset')) || 0)}px)`
        row.style.setProperty('--drag-offset', row.style.transform.match(/-?[\d.]+/)?.[0] ?? '0')
      }
      const scroll = () => {
        if (!dragging || !scrollArea) return
        const bounds = scrollArea.getBoundingClientRect()
        const speed = pointerY < bounds.top + 55 ? -10 : pointerY > bounds.bottom - 55 ? 10 : 0
        if (speed) { scrollArea.scrollTop += speed; update() }
        frame = requestAnimationFrame(scroll)
      }
      const cleanup = (cancel: boolean) => {
        cancelAnimationFrame(frame)
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
        window.removeEventListener('pointercancel', onCancel)
        row.classList.remove('is-player-dragging')
        handle.classList.remove('is-player-held')
        row.style.removeProperty('transform')
        row.style.removeProperty('--drag-offset')
        if (cancel) originalOrder.forEach((item) => table.append(item))
        else if (dragging) commit()
      }
      const onMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== event.pointerId) return
        pointerY = moveEvent.clientY
        if (!dragging && Math.abs(pointerY - startY) >= 4) {
          dragging = true
          row.classList.add('is-player-dragging')
          frame = requestAnimationFrame(scroll)
        }
        update()
      }
      const onUp = (upEvent: PointerEvent) => { if (upEvent.pointerId === event.pointerId) cleanup(false) }
      const onCancel = () => cleanup(true)
      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
      window.addEventListener('pointercancel', onCancel)
    })
  })
}
