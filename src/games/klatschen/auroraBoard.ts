/** Reconcile only the two normal Aurora table views. All other designs and
 * the setup/partner/finished screens retain the existing render path. */
const boardSelector = '.klatschen-play-screen, .klatschen-card-screen'

function copyAttributes(target: Element, source: Element) {
  for (const name of target.getAttributeNames()) {
    if (name !== 'style' && !source.hasAttribute(name)) target.removeAttribute(name)
  }
  for (const { name, value } of Array.from(source.attributes)) {
    if (name !== 'style' && target.getAttribute(name) !== value) target.setAttribute(name, value)
  }
}

function syncActionButton(target: HTMLButtonElement, source: HTMLButtonElement) {
  const actionChanged = target.dataset.klatschenAction !== source.dataset.klatschenAction
  copyAttributes(target, source)
  if (actionChanged) target.textContent = source.textContent
  target.disabled = source.disabled
}

function playCardDeparture(card: HTMLElement, board: HTMLElement, after: () => void) {
  if (card.classList.contains('is-aurora-departing')) return
  card.classList.add('is-aurora-departing')
  card.setAttribute('aria-hidden', 'true')
  // Render the upcoming avatar behind the still-opaque card. Do not remove the
  // card until the picture has decoded (normally already warmed in cache).
  const image = board.querySelector<HTMLImageElement>('.klatschen-turn img')
  const ready = image && !image.complete
    ? Promise.race([image.decode().catch(() => undefined), new Promise<void>((resolve) => setTimeout(resolve, 220))])
    : Promise.resolve()
  void ready.then(() => {
    if (!card.isConnected) return
    window.requestAnimationFrame(() => {
      if (!card.isConnected) return
      card.classList.add('is-aurora-revealing')
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      window.setTimeout(() => {
        if (!card.isConnected) return
        card.remove()
        after()
      }, reduced ? 0 : 185)
    })
  })
}

export function reconcileAuroraBoard(root: HTMLElement, content: string, onDepartureComplete: () => void) {
  const board = root.querySelector<HTMLElement>('.klatschen-stage > :is(.klatschen-play-screen, .klatschen-card-screen)')
  if (!board) return false
  const template = document.createElement('template')
  template.innerHTML = content
  const incoming = template.content.firstElementChild
  if (!(incoming instanceof HTMLElement) || !incoming.matches(boardSelector)) return false

  const circle = board.querySelector<HTMLElement>(':scope > .klatschen-card-circle')
  const nextCircle = incoming.querySelector<HTMLElement>(':scope > .klatschen-card-circle')
  const center = board.querySelector<HTMLElement>(':scope > .klatschen-center-controls')
  const nextCenter = incoming.querySelector<HTMLElement>(':scope > .klatschen-center-controls')
  const player = center?.querySelector<HTMLElement>('.klatschen-turn')
  const nextPlayer = nextCenter?.querySelector<HTMLElement>('.klatschen-turn')
  const action = board.querySelector<HTMLButtonElement>(':scope > :is(.klatschen-draw-button,.klatschen-next-button)')
  const nextAction = incoming.querySelector<HTMLButtonElement>(':scope > :is(.klatschen-draw-button,.klatschen-next-button)')
  const players = board.querySelector<HTMLButtonElement>(':scope > .klatschen-players-button')
  const nextPlayers = incoming.querySelector<HTMLButtonElement>(':scope > .klatschen-players-button')
  const held = board.querySelector<HTMLElement>(':scope > .klatschen-held-cards')
  const nextHeld = incoming.querySelector<HTMLElement>(':scope > .klatschen-held-cards')
  if (!circle || !nextCircle || !center || !nextCenter || !player || !nextPlayer
    || !action || !nextAction || !players || !nextPlayers || !held || !nextHeld) return false

  const slots = circle.querySelectorAll<HTMLElement>('[data-ring-slot]')
  const nextSlots = nextCircle.querySelectorAll<HTMLElement>('[data-ring-slot]')
  const heldSlots = held.querySelectorAll<HTMLElement>('.klatschen-effect-slot')
  const nextHeldSlots = nextHeld.querySelectorAll<HTMLElement>('.klatschen-effect-slot')
  if (slots.length !== nextSlots.length || heldSlots.length !== nextHeldSlots.length) return false

  board.className = incoming.className
  // Keep the entire circular stack in place. Only the logical slot that was
  // drawn (and its clipped copy) loses its back; all other nodes survive.
  slots.forEach((slot, index) => {
    const next = nextSlots[index]!
    if (slot.classList.contains('is-empty') === next.classList.contains('is-empty')) return
    copyAttributes(slot, next)
    slot.replaceChildren(...next.childNodes)
  })

  const oldCard = board.querySelector<HTMLElement>(':scope > .klatschen-drawn-card')
  const nextCard = incoming.querySelector<HTMLElement>(':scope > .klatschen-drawn-card')
  if (player.dataset.auroraPlayerKey !== nextPlayer.dataset.auroraPlayerKey) {
    player.dataset.auroraPlayerKey = nextPlayer.dataset.auroraPlayerKey
    player.style.setProperty('--current-player-color', nextPlayer.style.getPropertyValue('--current-player-color'))
    player.replaceChildren(...nextPlayer.childNodes)
  }

  heldSlots.forEach((slot, index) => {
    const next = nextHeldSlots[index]!
    if (slot.dataset.auroraSlotKey === next.dataset.auroraSlotKey) return
    copyAttributes(slot, next)
    slot.replaceChildren(...next.childNodes)
  })
  syncActionButton(action, nextAction)
  syncActionButton(players, nextPlayers)

  // Only transient dialogs are replaced. This leaves the game table, the
  // player, the circle, the status slots and the navigation intact.
  const permanent = new Set<Element>([circle, center, action, players, held])
  for (const child of Array.from(board.children)) {
    if (!permanent.has(child) && child !== oldCard) child.remove()
  }
  if (nextCard) {
    if (!oldCard || oldCard.dataset.auroraDrawIndex !== nextCard.dataset.auroraDrawIndex
      || oldCard.classList.contains('is-private-back') !== nextCard.classList.contains('is-private-back')
      || oldCard.classList.contains('is-aurora-departing')) {
      oldCard?.remove()
      board.append(nextCard)
    }
  } else if (oldCard) {
    action.disabled = true
    playCardDeparture(oldCard, board, onDepartureComplete)
  }
  for (const child of Array.from(incoming.children)) {
    if (child === nextCircle || child === nextCenter || child === nextAction || child === nextPlayers
      || child === nextHeld || child === nextCard || child.matches('.klatschen-drawn-card')) continue
    board.append(child)
  }
  return true
}
