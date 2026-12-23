import reverseIconInline from './assets/aurora/icons/reverse.webp?inline'

/** Aurora's visual variants are presentation only: player IDs, saved avatar
 * sources, cards, deck counts and multiplayer state remain theme-independent. */
export function isAuroraTheme() {
  return document.documentElement.dataset.themeChoice === 'aurora'
}

const icons = import.meta.glob(['./assets/aurora/icons/*.webp', '!./assets/aurora/icons/reverse.webp'], {
  eager: true, query: '?url', import: 'default',
}) as Record<string, string>

export const auroraIconBySymbol: Record<string, string> = {
  '👏': 'clap', '🎁': 'gift', '👉': 'point', '🙌': 'group', '✨': 'star',
  '⬅️': 'left', '➡️': 'right', '💭': 'bubble', '🎤': 'mic',
  '📜': 'scroll', '👥': 'people', '👕': 'shirt', '⏰': 'clock',
  '🗳️': 'vote', '✊': 'fist', '👀': 'eyes', '📖': 'book', '🌊': 'wave',
  '🥂': 'toast', '👍': 'thumb', '👃': 'nose', '✌️': 'double', '🤝': 'partner',
  '🤐': 'silent', '🔁': 'reverse', '✉️': 'envelope',
}

export function auroraCardIconMarkup(name: string, extraClass = '') {
  // Keep this repeatedly visible icon in the bundle: even a stale shortcut
  // or interrupted image request cannot leave a broken Reverse placeholder.
  const asset = name === 'reverse' ? reverseIconInline : icons[`./assets/aurora/icons/${name}.webp`] ?? icons['./assets/aurora/icons/bolt.webp']
  return `<img class="klatschen-effect-icon aurora-card-icon${extraClass ? ' ' + extraClass : ''}" src="${asset}" alt="" aria-hidden="true" draggable="false">`
}


const auroraSuitPaths: Record<string, string> = {
  heart: 'M32 54 7 28C-3 15 13 3 23 11l9 9 9-9C51 3 67 15 57 28Z',
  diamond: 'M32 4 54 32 32 60 10 32Z',
  star: 'm32 4 8.6 18.4 20.2 2.5-15 14.1 3.8 20-17.6-10-17.6 10 3.8-20L3.2 24.9l20.2-2.5Z',
  moon: 'M42 6C12 3 2 37 24 53c13 10 33 4 37-12C40 47 25 25 42 6Z',
}

export function auroraSuitMarkup(suit: string) {
  const shape = auroraSuitPaths[suit]
  return shape ? `<svg class="aurora-suit" viewBox="0 0 64 64" aria-hidden="true"><path d="${shape}" fill="currentColor"/><path d="${shape}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>` : ''
}
