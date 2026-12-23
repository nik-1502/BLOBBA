import { escapeHtml, knownAsset } from './safeMarkup.ts'
import { isAuroraTheme } from './auroraArt.ts'

const avatarModules = import.meta.glob('./assets/profil-Bilder-optimiert/*.png', {
  eager: true,
  query: '?url',
  import: 'default',
}) as Record<string, string>

const octiModules = import.meta.glob('./assets/aurora/octi-skins/*.webp', {
  eager: true, query: '?url', import: 'default',
}) as Record<string, string>

type OctiSkin = { id: string; label: string; fallback: string; color: string }

// Separate identity from rendering: the original nine avatar IDs and their
// pictures remain canonical. A skin selected in Aurora survives mode changes.
const octiSkins: OctiSkin[] = [
  { id: 'octi-classic', label: 'Classic', fallback: 'shot', color: '#A8E8E3' },
  { id: 'octi-cowboy', label: 'Cowboy', fallback: 'bier', color: '#E8B675' },
  { id: 'octi-pirate', label: 'Pirat', fallback: 'wein', color: '#F09595' },
  { id: 'octi-monkey', label: 'Affe', fallback: 'champagner', color: '#CECD8B' },
  { id: 'octi-astronaut', label: 'Astronaut', fallback: 'bierpong', color: '#A3C9F0' },
  { id: 'octi-knight', label: 'Ritter', fallback: 'shot', color: '#C8D6E4' },
  { id: 'octi-wizard', label: 'Magier', fallback: 'wuerfel', color: '#C0A2EF' },
  { id: 'octi-surfer', label: 'Surfer', fallback: 'cocktail', color: '#9AE6B8' },
  { id: 'octi-chef', label: 'Koch', fallback: 'whisky', color: '#F2B592' },
  { id: 'octi-ninja', label: 'Ninja', fallback: 'shot', color: '#B1B8CE' },
  { id: 'octi-robot', label: 'Roboter', fallback: 'bierpong', color: '#A4D9EE' },
  { id: 'octi-detective', label: 'Detektiv', fallback: 'whisky', color: '#DEB082' },
  { id: 'octi-dj', label: 'DJ', fallback: 'wuerfel', color: '#CBB5FA' },
  { id: 'octi-viking', label: 'Wikinger', fallback: 'bier', color: '#E4AA6D' },
  { id: 'octi-king', label: 'König', fallback: 'bierpong', color: '#B9C9F5' },
  { id: 'octi-gamer', label: 'Gamer', fallback: 'becher', color: '#F2A9D1' },
  { id: 'octi-skeleton', label: 'Skelett', fallback: 'shot', color: '#DAE0EC' },
  { id: 'octi-explorer', label: 'Entdecker', fallback: 'cocktail', color: '#B4D8A5' },
  { id: 'octi-disco', label: 'Disco', fallback: 'becher', color: '#F5B6E3' },
  { id: 'octi-dragon', label: 'Drache', fallback: 'cocktail', color: '#A8E0BD' },
]

const legacyToOcti: Record<string, string> = {
  bier: 'octi-cowboy', shot: 'octi-classic', becher: 'octi-gamer',
  cocktail: 'octi-surfer', whisky: 'octi-detective', wein: 'octi-pirate',
  champagner: 'octi-monkey', wuerfel: 'octi-wizard', bierpong: 'octi-astronaut',
}

type AvatarDefinition = {
  id: string
  fileName: string
  label: string
  color: string
}

export type AvatarOption = Omit<AvatarDefinition, 'fileName'> & { src: string }

// `color` is the exact flat fill of the light inner circle behind each motif.
const avatarDefinitions: AvatarDefinition[] = [
  { id: 'bier', fileName: 'bier.png', label: 'Bier', color: '#E68931' },
  { id: 'shot', fileName: 'shot.png', label: 'Shotglas', color: '#C3F4F8' },
  { id: 'becher', fileName: 'Becher.png', label: 'Beerpong-Becher', color: '#FF669A' },
  { id: 'cocktail', fileName: 'cocktail.png', label: 'Cocktail', color: '#4EA16B' },
  { id: 'whisky', fileName: 'whisky.png', label: 'Whisky', color: '#DA804A' },
  { id: 'wein', fileName: 'wein.png', label: 'Weinglas', color: '#F9817B' },
  { id: 'champagner', fileName: 'champagner.png', label: 'Champagner', color: '#A3BF00' },
  { id: 'wuerfel', fileName: 'würfel.png', label: 'Würfel', color: '#9377B5' },
  { id: 'bierpong', fileName: 'bierpong.png', label: 'Beerpong', color: '#5FA1B4' },
]

function moduleForFile(fileName: string) {
  return Object.entries(avatarModules).find(([path]) => path.endsWith(`/${fileName}`))?.[1] ?? ''
}

const legacyAvatarOptions: AvatarOption[] = avatarDefinitions.map(({ fileName, ...definition }) => ({
  ...definition,
  src: moduleForFile(fileName),
})).filter((avatar) => avatar.src)

const octiAvatarOptions: AvatarOption[] = octiSkins.map(({ id, label, color }) => ({
  id, label, color, src: octiModules[`./assets/aurora/octi-skins/${id}.webp`],
})).filter((avatar) => avatar.src)

// All IDs are valid for persistence and online snapshots. The picker only
// offers the collection for the active design.
export const avatarOptions: AvatarOption[] = [...legacyAvatarOptions, ...octiAvatarOptions]

export function visibleAvatarOptions() {
  return isAuroraTheme() ? octiAvatarOptions : legacyAvatarOptions
}

export function visibleAvatarId(id: string | null | undefined) {
  if (!id) return id
  return isAuroraTheme()
    ? legacyToOcti[id] ?? id
    : octiSkins.find((skin) => skin.id === id)?.fallback ?? id
}

export function avatarOption(avatarId: string | null | undefined) {
  return avatarOptions.find((avatar) => avatar.id === avatarId)
}

export function avatarSource(avatarId: string | null | undefined) {
  return avatarOption(avatarId)?.src ?? ''
}

export function avatarColor(avatarId: string | null | undefined) {
  return avatarOption(avatarId)?.color ?? '#8793a5'
}

export function defaultProfileIconMarkup() {
  return `<svg class="default-profile-icon" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
    <circle cx="32" cy="23" r="12"></circle>
    <path d="M11 57c1.6-13 9-20 21-20s19.4 7 21 20"></path>
  </svg>`
}

// Keep stored and transmitted URLs canonical; resolve the other art at render time.
export function avatarDisplaySource(source: string, preserveArtwork = false) {
  const canonical = knownAsset(source, avatarOptions)
  if (preserveArtwork || !canonical) return canonical
  const avatar = avatarOptions.find((option) => option.src === canonical)
  return avatarOption(visibleAvatarId(avatar?.id))?.src ?? canonical
}

export function avatarVisualMarkup(avatarId: string | null | undefined, alt = '', preserveArtwork = false) {
  const avatar = avatarOption(avatarId)
  return avatar
    ? `<img src="${avatarDisplaySource(avatar.src, preserveArtwork)}" alt="${escapeHtml(alt)}">`
    : defaultProfileIconMarkup()
}
