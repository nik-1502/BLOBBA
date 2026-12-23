import { headerIcon } from '../../headerIcons.ts'
import { escapeHtml, safeColor, safeCount } from '../../safeMarkup.ts'
import './klatschen.css'
import { eligiblePartnerIndexes, nonEmptyDeck, unusedOrAll } from './gameplayGuards.ts'
import { avatarDisplaySource, defaultProfileIconMarkup } from '../../profiles.ts'
import { auroraCardIconMarkup, auroraIconBySymbol, isAuroraTheme } from '../../auroraArt.ts'
import { reconcileAuroraBoard } from './auroraBoard.ts'
import { playSound, stopSound } from '../../audio/audioManager.ts'
import { defaultKlatschenCardCount, klatschenCardGroups, klatschenCardMap, type KlatschenCard } from './klatschenCards.ts'
import { greenDetectiveTasks, greenMindReadingQuestions, type LocalizedGamePrompt } from './greenSpecialCardContent.ts'
import thumbEffectIconUrl from '../../assets/smileys/processed/thumb.png'
import noseEffectIconUrl from '../../assets/smileys/processed/nose.png'
import doubleEffectIconUrl from '../../assets/smileys/processed/double.png'
import partnerEffectIconUrl from '../../assets/smileys/processed/partner.png'
import questionMasterEffectIconUrl from '../../assets/smileys/processed/question-master.png'
import reverseEffectIconUrl from '../../assets/smileys/processed/reverse.png'
import detectiveCardIconUrl from '../../assets/smileys/processed/detective.png'
import doppelgangerCardIconUrl from '../../assets/smileys/processed/doppelganger.png'
import mindReadingCardIconUrl from '../../assets/smileys/processed/mind-reading.png'
import greenCardIconSheetUrl from '../../assets/karten smileys/Glänzende blaue Cartoon-Icon-Sammlung.png'
import greenQuestionMasterIconUrl from '../../assets/karten smileys/1b32411b-e9c9-474c-9b45-3f31f2e4c803.png'
import greenNoseIconUrl from '../../assets/karten smileys/d87ba526-e5d3-4d6b-819f-99fd374e7578.png'
import greenDoubleIconUrl from '../../assets/karten smileys/1dfa741b-d56e-42ca-8162-9669130528f3.png'
import { greenCardIconShapes } from './greenCardIconShapes'
import { greenEffectIconShapes } from './greenEffectIconShapes'

export type KlatschenPlayerSetup = { id?: string; name: string; avatar: string; avatarColor: string }
export type KlatschenPlayer = KlatschenPlayerSetup & { id: string; drinks: number; heldCards: string[]; partnerIds: string[]; detectiveTask?: { task: string; turnsRemaining: number; rounds: number } | null }
export type KlatschenPhase = 'rule' | 'turn' | 'card' | 'finished'

export type KlatschenGameState = {
  phase: KlatschenPhase
  players: KlatschenPlayer[]
  currentPlayerIndex: number
  deck: string[]
  drawIndex: number
  remainingSlots: number[]
  currentCardId: string | null
  drawnSlot: number | null
  selectedTargetIndex: number | null
  openedHeldCardId: string | null
  openedHeldCardOwnerId: string | null
  usedCardsReviewPending?: boolean
  currentDetectiveTask?: string | null
  currentMindReadingQuestion?: string | null
  openedDetectiveTask?: boolean
  usedDetectiveTaskIds?: string[]
  usedMindReadingQuestionIds?: string[]
  usedVoteCardIds?: string[]
  detectiveReviewPending?: boolean
}

type KlatschenOptions = {
  cardCounts?: Record<string, number>
  deferInitialDealUntilTransition?: boolean
  localPlayerId?: string
  /** Hybrid devices may also take turns for slots that have no phone yet. */
  canControlPlayer?: (playerId: string) => boolean
  actionsLocked?: () => boolean
  initialState?: KlatschenGameState | null
  onStateChange?: (state: KlatschenGameState) => void
  onLeave?: () => void
  onRestart?: () => void
  onSettings?: () => void
}

let root: HTMLElement | null = null
let state: KlatschenGameState
let options: KlatschenOptions = {}
let revealTimer: number | undefined
let layoutFrame: number | undefined
let dealTimer: number | undefined
let dealAnimationActive = false
let lastSoundedDrawIndex = 0
let lastAnimatedDrawIndex = 0
let playersDialogOpen = false
let auroraRevealUntil = 0
const auroraPreloadedAvatars = new Map<string, HTMLImageElement>()
type PartnerGroupIdentity = { id: string; creationIndex: number }
const partnerGroupIdentityByPlayer = new Map<string, PartnerGroupIdentity>()
let nextPartnerGroupIndex = 0
const partnerGroupColorCount = 9
const DEAL_SOUND_AUDIBLE_DURATION = .508
const DEAL_CARD_DURATION = .11
const USED_CARD_REVIEW_KEY = 'blobba-blobben-used-card-review'

function usedCardReviewEnabled() {
  return localStorage.getItem(USED_CARD_REVIEW_KEY) !== 'false'
}

function shuffle<T>(items: T[]) {
  const result = [...items]
  for (let index = result.length - 1; index > 0; index -= 1) {
    const target = Math.floor(Math.random() * (index + 1))
    ;[result[index], result[target]] = [result[target]!, result[index]!]
  }
  return result
}

function takeUnusedPrompt(pool: LocalizedGamePrompt[], usedIds: string[]) {
  const unused = pool.filter((prompt) => !usedIds.includes(prompt.id))
  const prompt = shuffle(unused.length ? unused : pool)[0]
  if (!prompt) return ''
  usedIds.push(prompt.id)
  return document.documentElement.lang === 'en' ? prompt.en : prompt.de
}


function playerNameColor(player: KlatschenPlayer) {
  return `style="--player-name-color:${safeColor(player.avatarColor)}"`
}

function partnerGroupDisplay(player: KlatschenPlayer) {
  const playerIds = new Set(state.players.map((candidate) => candidate.id))
  const members = [...new Set([player.id, ...player.partnerIds])].filter((id) => playerIds.has(id)).sort()
  if (members.length < 2) return null
  const existingGroups = members
    .map((id) => partnerGroupIdentityByPlayer.get(id))
    .filter((group): group is PartnerGroupIdentity => Boolean(group))
    .sort((left, right) => left.creationIndex - right.creationIndex)
  let group = existingGroups[0]
  if (!group) {
    group = { id: `partner-group-${nextPartnerGroupIndex + 1}`, creationIndex: nextPartnerGroupIndex }
    nextPartnerGroupIndex += 1
  }
  members.forEach((id) => partnerGroupIdentityByPlayer.set(id, group))
  return { size: members.length, colorIndex: group.creationIndex % partnerGroupColorCount }
}

function createState(setups: KlatschenPlayerSetup[]): KlatschenGameState {
  const players = setups.map((player, index) => ({ ...player, name: player.name.trim() || defaultKlatschenPlayerName(index), id: player.id ?? `${index}-${player.name}`, drinks: 0, heldCards: [], partnerIds: [], detectiveTask: null }))
  const partnerCardCount = Math.max(0, players.length - 2)
  const generatedDeck = klatschenCardGroups.flatMap(({ title, cards }) => {
    const defaultCount = title === 'Blobb-Partner' ? partnerCardCount : defaultKlatschenCardCount(title, cards.length)
    const count = Math.max(0, Math.min(12, options.cardCounts?.[title] ?? defaultCount))
    // Keep vote slots generic and choose the question at draw-time from the
    // full pool, excluding questions already drawn in this game.
    if (title === 'Abstimmung') return Array.from({ length: count }, () => 'vote-random')
    const randomizedCards = shuffle(cards)
    return Array.from({ length: count }, (_, index) => randomizedCards[index % randomizedCards.length]!.id)
  })
  const deck = nonEmptyDeck(generatedDeck)
  return {
    phase: 'turn',
    players,
    currentPlayerIndex: 0,
    deck: shuffle(deck),
    drawIndex: 0,
    remainingSlots: deck.map((_, index) => index),
    currentCardId: null,
    drawnSlot: null,
    selectedTargetIndex: null,
    openedHeldCardId: null,
    openedHeldCardOwnerId: null,
    usedCardsReviewPending: false,
    currentDetectiveTask: null,
    currentMindReadingQuestion: null,
    openedDetectiveTask: false,
    usedDetectiveTaskIds: [],
    usedMindReadingQuestionIds: [],
    usedVoteCardIds: [],
    detectiveReviewPending: false,
  }
}

function currentPlayer() {
  return state.players[state.currentPlayerIndex]!
}

function canControl() {
  if (options.canControlPlayer) return options.canControlPlayer(currentPlayer().id)
  return !options.localPlayerId || currentPlayer().id === options.localPlayerId
}

function avatarMarkup(player: KlatschenPlayer, className = 'klatschen-avatar') {
  const source = avatarDisplaySource(player.avatar, Boolean(options.canControlPlayer || options.localPlayerId))
  const avatar = source ? `<img src="${escapeHtml(source)}" alt="Profilbild von ${escapeHtml(player.name)}">` : defaultProfileIconMarkup()
  return `<span class="${className} ${source ? '' : 'is-default'}" style="--avatar-ring:${safeColor(player.avatarColor)}">${avatar}</span>`
}

function publish() {
  options.onStateChange?.(structuredClone(state))
}

function circleSlotAngle(slot: number) {
  return slot * 360 / Math.max(1, state.deck.length)
}

function cardBackMarkup(slot: number, upper: boolean) {
  const count = state.deck.length
  // The upper stack wraps its depth order at 6 o'clock; the lower one at
  // 12 o'clock. Each cut is hidden by the other stack's clip, including gaps
  // left by draws. Both stacks use the same positions and deal timing.
  const order = upper ? (slot + Math.floor(count / 2)) % count : slot
  const present = state.remainingSlots.includes(slot)
  const slotClass = upper ? 'klatschen-circle-copy' : 'klatschen-circle-slot'
  return `<div class="${slotClass} ${present ? '' : 'is-empty'}" data-ring-slot="${slot}" style="--slot-angle:${circleSlotAngle(slot)}deg;--slot-layer:${count - order}" aria-hidden="${upper || !present}">${present ? '<div class="klatschen-card-back"><span><i>B</i>B</span></div>' : ''}</div>`
}

function circleMarkup() {
  const lower = state.deck.map((_, slot) => cardBackMarkup(slot, false)).join('')
  const upper = state.deck.map((_, slot) => cardBackMarkup(slot, true)).join('')
  return `<div class="klatschen-card-circle${dealAnimationActive ? ' is-dealing' : ''}" aria-label="Kartenkreis"><div class="klatschen-circle-stack is-lower">${lower}</div><div class="klatschen-circle-stack is-upper" aria-hidden="true">${upper}</div></div>`
}

function playerTurnMarkup() {
  const player = currentPlayer()
  const nameSizeClass = player.name.length > 18 ? 'is-very-long' : player.name.length > 11 ? 'is-long' : ''
  return `<div class="klatschen-turn"${isAuroraTheme() ? ` data-aurora-player-key="${escapeHtml(JSON.stringify([player.id, player.name, player.avatar, player.avatarColor]))}"` : ''} style="--current-player-color:${safeColor(player.avatarColor)}">${avatarMarkup(player)}<strong class="${nameSizeClass}">${escapeHtml(player.name)}</strong></div>`
}

function heldCardLabel(card: KlatschenCard) {
  if (card.title === 'Nasen-Blobb') return 'Nasen...'
  if (card.title === 'Daumen-Blobb') return 'Daumen...'
  if (card.title === 'Fragenmeister') return 'FragenM...'
  if (card.title === 'Doppel-Blobb') return 'Doppel...'
  return card.title
}

type EffectIconName = 'thumb' | 'nose' | 'double' | 'partner' | 'question-master' | 'reverse'

const effectIcons: Record<EffectIconName, string> = {
  thumb: thumbEffectIconUrl,
  nose: noseEffectIconUrl,
  double: doubleEffectIconUrl,
  partner: partnerEffectIconUrl,
  'question-master': questionMasterEffectIconUrl,
  reverse: reverseEffectIconUrl,
}

function effectIconName(cardId: string): EffectIconName | null {
  if (cardId.startsWith('thumb-clapper') || cardId === 'duel-thumb') return 'thumb'
  if (cardId.startsWith('nose-clapper')) return 'nose'
  if (cardId.startsWith('double-clap')) return 'double'
  if (cardId.startsWith('question-rule')) return 'question-master'
  if (cardId === 'clap-partner' || cardId === 'partner-status') return 'partner'
  if (cardId === 'green-reverse') return 'reverse'
  return null
}

function effectIconMarkup(cardId: string, extraClass = '', isSlot = false) {
  const name = effectIconName(cardId)
  if (!name) return ''
  if (isAuroraTheme()) return auroraCardIconMarkup(name === 'question-master' ? 'question' : name, extraClass)
  if (usesIllustratedCards()) {
    const className = `klatschen-effect-icon${extraClass ? ` ${extraClass}` : ''}`
    if (name === 'nose' || name === 'double' || name === 'reverse') {
      const source = name === 'nose' ? greenNoseIconUrl : name === 'double' ? greenDoubleIconUrl : reverseEffectIconUrl
      return `<img class="${className}" src="${source}" alt="" aria-hidden="true" draggable="false">`
    }
    if (isSlot && name === 'partner') {
      const shape = greenEffectIconShapes.partner
      const source = greenCardIconSheetUrl
      const maskId = `green-effect-symbol-${greenSpriteInstanceId++}`
      return `<svg class="${className}" viewBox="${shape.viewBox}" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><defs><clipPath id="${maskId}"><path d="${shape.path}" /></clipPath></defs><image href="${source}" width="${shape.width}" height="${shape.height}" clip-path="url(#${maskId})" /></svg>`
    }
    if (name === 'question-master') {
      return `<img class="klatschen-effect-icon${extraClass ? ` ${extraClass}` : ''}" src="${greenQuestionMasterIconUrl}" alt="" aria-hidden="true" draggable="false">`
    }
    const symbolByEffect: Record<Exclude<EffectIconName, 'question-master'>, string> = {
      thumb: '👍', nose: '👃', double: '✌️', partner: '🤝', reverse: '🔁',
    }
    return greenCardSpriteMarkup(greenCardIcons[symbolByEffect[name]]!, `klatschen-effect-icon${extraClass ? ` ${extraClass}` : ''}`)
  }
  return `<img class="klatschen-effect-icon${extraClass ? ` ${extraClass}` : ''}" src="${effectIcons[name]}" alt="" aria-hidden="true" draggable="false">`
}

function cardSymbolMarkup(card: KlatschenCard, extraClass = '') {
  if (isAuroraTheme()) {
    const effect = effectIconName(card.id)
    const icon = effect === 'question-master' ? 'question' : effect ?? auroraIconBySymbol[card.symbol] ?? 'bolt'
    return auroraCardIconMarkup(icon, extraClass)
  }
  return effectIconName(card.id) ? effectIconMarkup(card.id, extraClass) : escapeHtml(card.symbol)
}

// Die Masken folgen den Originalkonturen und enthalten die zugehörigen Spritzer.
const greenCardIcons: Record<string, readonly [number, number]> = {
  '👏': [0, 0], '🎁': [1, 0], '👉': [2, 0], '🙌': [3, 0], '✨': [4, 0], '⬅️': [5, 0],
  '➡️': [0, 1], '💭': [1, 1], '🎤': [2, 1], '📜': [3, 1], '👥': [4, 1], '👕': [5, 1],
  '⏰': [0, 2], '🗳️': [1, 2], '✊': [2, 2], '👀': [3, 2], '📖': [4, 2], '🌊': [5, 2],
  '🥂': [0, 3], '👍': [1, 3], '👃': [2, 3], '✌️': [3, 3], '🤝': [4, 3], '🤐': [5, 3],
}

let greenSpriteInstanceId = 0

function greenCardSpriteMarkup(cell: readonly [number, number], className: string) {
  const [column, row] = cell
  const shape = greenCardIconShapes[row * 6 + column]!
  const maskId = `green-card-symbol-${row}-${column}-${greenSpriteInstanceId++}`
  return `<svg class="${className}" viewBox="${shape.viewBox}" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><defs><clipPath id="${maskId}"><path d="${shape.path}" /></clipPath></defs><image href="${greenCardIconSheetUrl}" x="0" y="0" width="1536" height="1024" clip-path="url(#${maskId})" /></svg>`
}

function usesIllustratedCards() {
  return ['green', 'aurora'].includes(document.documentElement.dataset.themeChoice ?? '')
}

function drawnCardSymbolMarkup(card: KlatschenCard) {
  if (isAuroraTheme()) return cardSymbolMarkup(card)
  if (usesIllustratedCards()) {
    const specialIcon = card.id === 'green-reverse' ? reverseEffectIconUrl
      : card.id === 'green-detective' ? detectiveCardIconUrl
        : card.id === 'green-doppelganger' ? doppelgangerCardIconUrl
          : card.id === 'green-mind-reading' ? mindReadingCardIconUrl
            : null
    if (specialIcon) {
      const iconClass = card.id === 'green-reverse' ? 'klatschen-effect-icon klatschen-reverse-card-icon'
        : card.id === 'green-doppelganger' ? 'klatschen-effect-icon klatschen-doppelganger-card-icon'
          : card.id === 'green-mind-reading' ? 'klatschen-effect-icon klatschen-mind-reading-card-icon'
          : 'klatschen-effect-icon'
      return `<img class="${iconClass}" src="${specialIcon}" alt="" aria-hidden="true" draggable="false">`
    }
  }
  if (usesIllustratedCards() && card.id.startsWith('double-clap')) {
    return `<img class="klatschen-effect-icon" src="${greenDoubleIconUrl}" alt="" aria-hidden="true" draggable="false">`
  }
  if (usesIllustratedCards() && card.id.startsWith('nose-clapper')) {
    return `<img class="klatschen-effect-icon" src="${greenNoseIconUrl}" alt="" aria-hidden="true" draggable="false">`
  }
  if (usesIllustratedCards() && card.id.startsWith('question-rule')) {
    return `<img class="klatschen-effect-icon" src="${greenQuestionMasterIconUrl}" alt="" aria-hidden="true" draggable="false">`
  }
  const greenSymbol = card.type === 'drink-self' ? '👉'
    : card.type === 'choose-player' || card.type === 'distribute' ? '🎁'
      : card.symbol
  const cell = usesIllustratedCards() ? greenCardIcons[greenSymbol] : undefined
  if (!cell) return cardSymbolMarkup(card)
  return greenCardSpriteMarkup(cell, 'klatschen-card-sprite')
}

function effectCardPriority(cardId: string) {
  if (cardId.startsWith('nose-clapper')) return 0
  if (cardId.startsWith('thumb-clapper')) return 1
  if (cardId.startsWith('double-clap')) return 2
  if (cardId === 'green-reverse') return 3
  if (cardId === 'clap-partner' || cardId === 'partner-status') return 4
  return 5
}

function heldCardsMarkup() {
  const slotCardIds = ['nose-clapper-1', 'thumb-clapper-1', 'double-clap', 'green-reverse', 'clap-partner', 'question-rule']
  const slotNames: EffectIconName[] = ['nose', 'thumb', 'double', 'reverse', 'partner', 'question-master']
  const cards: Array<string | null> = Array(slotCardIds.length).fill(null)
  const visiblePlayers = [currentPlayer()]
  visiblePlayers.forEach((player) => {
    const stacks = player.heldCards.reduce<Array<{ card: KlatschenCard; count: number }>>((result, cardId) => {
      const card = klatschenCardMap.get(cardId)
      if (!card || card.id === 'clap-partner') return result
      const stack = result.find((item) => item.card.title === card.title)
      if (stack) stack.count += 1
      else result.push({ card, count: 1 })
      return result
    }, [])
    stacks.forEach(({ card, count }) => {
      const slot = effectCardPriority(card.id)
      if (slot < cards.length) cards[slot] = `<button type="button" class="klatschen-held-preview" data-klatschen-held="${escapeHtml(card.id)}" data-klatschen-owner="${escapeHtml(player.id)}" aria-label="${escapeHtml(heldCardLabel(card))}${count > 1 ? `, ${count} Karten` : ''}">${count > 1 ? `<b class="klatschen-held-count" aria-hidden="true">${count}</b>` : ''}${effectIconMarkup(card.id, '', true)}</button>`
    })
  })
  const renderedPairs = new Set<string>()
  visiblePlayers.forEach((player) => {
    const partners = player.partnerIds.map((id) => state.players.find((item) => item.id === id)).filter((item): item is KlatschenPlayer => Boolean(item))
    if (!partners.length) return
    const groupKey = [player.id, ...partners.map((partner) => partner.id)].sort().join('|')
    if (renderedPairs.has(groupKey)) return
    renderedPairs.add(groupKey)
    const partnerNames = partners.map((partner) => partner.name).join(', ')
    cards[effectCardPriority('partner-status')] = `<button type="button" class="klatschen-held-preview" data-klatschen-held="partner-status" data-klatschen-owner="${escapeHtml(player.id)}" aria-label="Blobb-Partner: ${escapeHtml(partnerNames)}"><b class="klatschen-held-count" aria-hidden="true">${partners.length}</b>${effectIconMarkup('clap-partner', '', true)}</button>`
  })
  const content = cards.map((card, index) => `<div class="klatschen-effect-slot effect-${slotNames[index]}${card ? ' is-filled' : ''}"${isAuroraTheme() ? ` data-aurora-slot-key="${escapeHtml(card ?? 'empty')}"` : ''}>${card ?? `<span class="klatschen-effect-placeholder" aria-hidden="true">${effectIconMarkup(slotCardIds[index]!, '', true)}</span>`}</div>`).join('')
  return `<section class="klatschen-held-cards has-six-slots" aria-label="Aktive Blobb-Karten und Zustände"><div>${content}</div></section>`
}

function heldCardDialogMarkup() {
  if (state.openedHeldCardId === 'partner-status') {
    const owner = state.players.find((player) => player.id === state.openedHeldCardOwnerId)
    const partners = owner?.partnerIds.map((id) => state.players.find((player) => player.id === id)).filter((player): player is KlatschenPlayer => Boolean(player)) ?? []
    if (!owner || !partners.length) return ''
    const heading = partners.length === 1 ? 'Dein Blobb-Partner:' : 'Deine Blobb-Partner:'
    return `<div class="klatschen-held-dialog-backdrop" data-klatschen-action="cancel-held"><article class="klatschen-held-dialog klatschen-partner-dialog" role="dialog" aria-modal="true" aria-labelledby="partner-dialog-title"><span aria-hidden="true">${effectIconMarkup('clap-partner', 'klatschen-dialog-effect-icon')}</span><h2 id="partner-dialog-title">${heading}</h2><div class="klatschen-partner-dialog-list">${partners.map((partner) => `<div>${avatarMarkup(partner)}<strong class="player-name-color" ${playerNameColor(partner)}>${escapeHtml(partner.name)}</strong></div>`).join('')}</div><button class="game-button primary" data-klatschen-action="cancel-held">Schließen</button></article></div>`
  }
  const cardId = state.openedHeldCardId === 'partner-status' ? 'clap-partner' : state.openedHeldCardId
  const card = cardId ? klatschenCardMap.get(cardId) : undefined
  if (!card) return ''
  if (cardId === 'green-reverse') {
    return `<div class="klatschen-held-dialog-backdrop" data-klatschen-action="cancel-held"><article class="klatschen-held-dialog" role="dialog" aria-modal="true" aria-labelledby="held-card-title"><h2 id="held-card-title">Reverse-Karte</h2><span>${effectIconMarkup(card.id, 'klatschen-dialog-effect-icon')}</span><h3>${escapeHtml(card.title)}</h3><p>${escapeHtml(card.description)}</p><button class="game-button primary" data-klatschen-action="cancel-held">Schließen</button></article></div>`
  }
  return `<div class="klatschen-held-dialog-backdrop" data-klatschen-action="cancel-held"><article class="klatschen-held-dialog" role="dialog" aria-modal="true" aria-labelledby="held-card-title"><h2 id="held-card-title">Blobb-Karte entfernen?</h2><span>${cardSymbolMarkup(card, 'klatschen-dialog-effect-icon')}</span><h3>${escapeHtml(card.title)}</h3><p>${escapeHtml(card.description)}</p><div><button class="game-button klatschen-cancel-remove" data-klatschen-action="cancel-held">Nein</button><button class="game-button primary" data-klatschen-action="remove-held">Ja</button></div></article></div>`
}

function playersButtonMarkup() {
  return `<button type="button" class="game-button klatschen-players-button" data-klatschen-action="players">Mitspieler</button>`
}

function playersDialogMarkup() {
  if (!playersDialogOpen) return ''
  const rows = state.players.map((player) => {
    const slots: Array<{ cardId: string; count: number } | null> = Array(6).fill(null)
    player.heldCards.forEach((cardId) => {
      const card = klatschenCardMap.get(cardId)
      if (!card || card.id === 'clap-partner') return
      const slot = effectCardPriority(card.id)
      if (slot >= slots.length) return
      if (slots[slot]) slots[slot]!.count += 1
      else slots[slot] = { cardId: card.id, count: 1 }
    })
    const partnerGroup = partnerGroupDisplay(player)
    if (partnerGroup) slots[4] = { cardId: 'clap-partner', count: partnerGroup.size }
    const slotNames: EffectIconName[] = ['nose', 'thumb', 'double', 'reverse', 'partner', 'question-master']
    const cards = slots.flatMap((entry, index) => {
      if (!entry) return []
      const count = entry.count
      const countMarkup = count > 1 || (index === 4 && count === 1) ? `<b class="klatschen-held-count" aria-hidden="true">${count}</b>` : ''
      const content = `<span class="klatschen-held-preview" aria-label="${escapeHtml(heldCardLabel(klatschenCardMap.get(entry.cardId)!))}${index === 4 ? `, ${count} Spieler` : count > 1 ? `, ${count} Karten` : ''}">${countMarkup}${effectIconMarkup(entry.cardId)}</span>`
      const partnerGroupClass = index === 4 && partnerGroup ? ` partner-group-${partnerGroup.colorIndex}` : ''
      return [`<div class="klatschen-effect-slot effect-${slotNames[index]} is-filled${partnerGroupClass}">${content}</div>`]
    }).join('')
    return `<section class="klatschen-player-card-row"><div class="klatschen-player-card-person">${avatarMarkup(player)}<strong class="player-name-color" ${playerNameColor(player)}>${escapeHtml(player.name)}</strong></div><div class="klatschen-player-card-list">${cards}</div></section>`
  }).join('')
  return `<div class="klatschen-players-backdrop" data-klatschen-action="close-players"><article class="klatschen-players-dialog" role="dialog" aria-modal="true" aria-labelledby="klatschen-players-title"><h2 id="klatschen-players-title">Mitspieler</h2><div class="klatschen-player-card-table">${rows}</div><button type="button" class="game-button primary" data-klatschen-action="close-players">Schließen</button></article></div>`
}

function isReviewableCard(cardId: string) {
  return cardId === 'green-reverse' || cardId.startsWith('thumb-clapper') || cardId.startsWith('nose-clapper') || cardId.startsWith('double-clap')
}

function usedCardsReviewMarkup() {
  if (!canControl() || !state.usedCardsReviewPending || state.detectiveReviewPending || state.phase !== 'turn') return ''
  const cards = currentPlayer().heldCards.map((id, index) => ({ card: klatschenCardMap.get(id), index }))
    .filter(({ card }) => card && isReviewableCard(card.id))
  if (!cards.length) return ''
  const disabled = canControl() ? '' : 'disabled'
  return `<div class="klatschen-held-dialog-backdrop klatschen-used-review-backdrop"><section class="klatschen-held-dialog klatschen-used-review" role="dialog" aria-modal="true" aria-labelledby="used-cards-title">
    <h2 id="used-cards-title">Welche Karten hast du schon benutzt?</h2>
    <p>Wähle alle benutzten Karten aus.</p>
    <div class="klatschen-used-review-list">${cards.map(({ card, index }) => `<label class="klatschen-used-review-option"><input type="checkbox" data-used-card-index="${index}" ${disabled}><span class="klatschen-used-review-icon">${effectIconMarkup(card!.id)}</span><strong>${escapeHtml(card!.title)}</strong></label>`).join('')}</div>
    <div><button class="game-button primary" data-klatschen-action="used-cards-confirm" ${disabled}>Bestätigen</button></div>
  </section></div>`
}

function detectiveTaskReviewMarkup() {
  if (!canControl() || !state.detectiveReviewPending || state.phase !== 'turn' || !currentPlayer().detectiveTask) return ''
  const disabled = canControl() ? '' : 'disabled'
  const task = currentPlayer().detectiveTask!.task
  const taskReveal = canControl() ? `<details class="klatschen-detective-secret"><summary class="game-button"><span class="klatschen-secret-open">Aufgabe öffnen</span><span class="klatschen-secret-close">Aufgabe schließen</span></summary><p class="klatschen-detective-review-task"><span class="klatschen-detective-task-label">Deine geheime Aufgabe</span><span class="klatschen-detective-task-text">${escapeHtml(task)}</span></p></details>` : ''
  return `<div class="klatschen-held-dialog-backdrop"><section class="klatschen-held-dialog klatschen-detective-review" role="dialog" aria-modal="true" aria-labelledby="detective-review-title"><h2 id="detective-review-title">Hast du die Aufgabe geschafft?</h2>${taskReveal}<p>Wenn niemand die Aufgabe benennen kann, blobben alle anderen <span class="klatschen-detective-review-highlight">dreimal</span>. Wurde sie erraten, blobbst du <span class="klatschen-detective-review-highlight">dreimal</span>.</p><div><button class="game-button primary" data-klatschen-action="detective-review-continue" ${disabled}>Weiter</button></div></section></div>`
}

function renderTurn() {
  const action = `<button class="game-button primary klatschen-draw-button" data-klatschen-action="draw" ${dealAnimationActive || state.detectiveReviewPending || state.usedCardsReviewPending ? 'disabled' : ''}>Nächste Karte ziehen</button>`
  const controls = isAuroraTheme() ? `<div class="klatschen-center-controls">${playerTurnMarkup()}</div>${action}` : `<div class="klatschen-center-controls">${playerTurnMarkup()}${action}</div>`
  return `<section class="klatschen-play-screen">${circleMarkup()}${controls}${playersButtonMarkup()}${heldCardsMarkup()}${heldCardDialogMarkup()}${playersDialogMarkup()}${usedCardsReviewMarkup()}${detectiveTaskReviewMarkup()}</section>`
}

function drawnCardMarkup(card: KlatschenCard) {
  const angle = circleSlotAngle(state.drawnSlot ?? 0)
  const settled = state.drawIndex <= lastAnimatedDrawIndex
  const activeEffect = card.id === 'duel-thumb' ? null : effectIconName(card.id)
  const effectClass = activeEffect ? ` is-effect-card effect-${activeEffect}` : ''
  const ruleClass = card.type === 'temporary-rule' ? ' is-rule-card' : ''
  const specialCardClass = card.id.startsWith('green-') ? ' is-green-special-card' : ''
  const newCardClass = ['green-reverse', 'green-detective', 'green-doppelganger', 'green-mind-reading'].includes(card.id) ? ' is-new-card' : ''
  const backSymbol = usesIllustratedCards() ? '<span><i>B</i>B</span>' : ''
  const player = currentPlayer()
  const prompt = card.id === 'green-mind-reading' && state.currentMindReadingQuestion
    ? `<small class="klatschen-card-prompt">${escapeHtml(state.currentMindReadingQuestion)}</small>`
    : ''
  const detectiveButton = card.id === 'green-detective'
    ? '<button type="button" class="game-button primary klatschen-detective-open" data-klatschen-action="detective-open">Aufgabe öffnen</button>'
    : ''
  const detectiveDescription = card.id === 'green-detective' && player.detectiveTask
    ? `${card.description} Du hast ${player.detectiveTask.rounds} ${player.detectiveTask.rounds === 1 ? 'Runde' : 'Runden'} Zeit.`
    : card.id === 'clap-partner' && !eligiblePartnerIndexes(state.players, state.currentPlayerIndex).length
      ? 'Du hast keinen freien Blobb-Partner mehr. Ziehe beim nächsten Zug wie gewohnt weiter.'
      : card.description
  const copy = `${prompt}<p>${escapeHtml(detectiveDescription)}</p>${card.suggestedRule ? `<small>Vorschlag: ${escapeHtml(card.suggestedRule)}</small>` : ''}${detectiveButton}`
  // Aurora reserves a distinct text region; other designs retain exactly
  // their existing card structure and styling.
  const cardCopy = isAuroraTheme() ? `<div class="aurora-card-copy">${copy}</div>` : copy
  return `<article class="klatschen-drawn-card${effectClass}${ruleClass}${specialCardClass}${newCardClass}"${isAuroraTheme() ? ` data-aurora-draw-index="${safeCount(state.drawIndex)}"` : ''} style="--draw-angle:${angle}deg;--draw-counter-angle:${-angle}deg"><div class="klatschen-drawn-inner${settled ? ' is-settled' : ''}"><div class="klatschen-drawn-back" aria-hidden="true">${backSymbol}</div><div class="klatschen-drawn-front"><h2>${escapeHtml(card.title)}</h2><span class="klatschen-card-symbol" aria-hidden="true">${drawnCardSymbolMarkup(card)}</span>${cardCopy}<div class="klatschen-drawn-player" ${playerNameColor(player)}>${avatarMarkup(player)}<strong>${escapeHtml(player.name)}</strong></div></div></div></article>`
}

function detectiveTaskDialogMarkup() {
  if (!state.openedDetectiveTask || !state.currentDetectiveTask) return ''
  // Online spectators must not see the active player's secret task in the UI.
  if (!canControl()) return `<div class="klatschen-detective-backdrop"><article class="klatschen-held-dialog klatschen-detective-dialog" role="dialog" aria-modal="true" aria-labelledby="detective-task-title"><h2 id="detective-task-title">Geheime Aufgabe</h2><p>Der aktuelle Spieler liest gerade seine Aufgabe.</p></article></div>`
  return `<div class="klatschen-detective-backdrop"><article class="klatschen-held-dialog klatschen-detective-dialog" role="dialog" aria-modal="true" aria-labelledby="detective-task-title"><h2 id="detective-task-title">Deine geheime Aufgabe</h2><p>${escapeHtml(state.currentDetectiveTask)}</p><button class="game-button primary" data-klatschen-action="detective-done">Fertig</button></article></div>`
}

function needsTarget(card: KlatschenCard) {
  return card.id === 'clap-partner' && eligiblePartnerIndexes(state.players, state.currentPlayerIndex).length > 0
}

function renderPartnerTargetScreen() {
  const owner = currentPlayer()
  return `<section class="klatschen-partner-target-screen"><p class="eyebrow">Blobb-Partner</p><h2>Wer soll dein Blobb-Partner sein?</h2><div class="klatschen-partner-player-list" aria-label="Partner auswählen">${state.players.map((player, index) => {
    const isSelf = index === state.currentPlayerIndex
    const isExistingPartner = owner.partnerIds.includes(player.id)
    const unavailable = isSelf || isExistingPartner
    const unavailableLabel = isSelf ? 'Du kannst dich nicht selbst wählen' : `${player.name} ist bereits dein Blobb-Partner`
    return `<button class="game-button${unavailable ? ' is-unavailable' : ''}" data-klatschen-target="${index}" ${unavailable ? `disabled aria-label="${escapeHtml(unavailableLabel)}"` : ''}>${avatarMarkup(player)}<span class="player-name-color" ${playerNameColor(player)}>${escapeHtml(player.name)}</span></button>`
  }).join('')}</div></section>`
}

function renderPrivateCardBack() {
  const angle = circleSlotAngle(state.drawnSlot ?? 0)
  const settled = state.drawIndex <= lastAnimatedDrawIndex
  const backSymbol = usesIllustratedCards() ? '<span><i>B</i>B</span>' : ''
  const playerBehindCard = (document.documentElement.dataset.themeChoice === 'green' || isAuroraTheme()) ? `<div class="klatschen-center-controls">${playerTurnMarkup()}</div>` : ''
  const back = `<article class="klatschen-drawn-card is-private-back" data-aurora-draw-index="${safeCount(state.drawIndex)}" aria-label="Verdeckte Karte" style="--draw-angle:${angle}deg;--draw-counter-angle:${-angle}deg"><div class="klatschen-drawn-inner${settled ? ' is-settled' : ''}"><div class="klatschen-drawn-back">${backSymbol}</div></div></article>`
  return `<section class="klatschen-card-screen">${circleMarkup()}${playerBehindCard}${back}${playersButtonMarkup()}${heldCardsMarkup()}${playersDialogMarkup()}<div class="klatschen-card-actions"></div><button class="game-button primary klatschen-next-button" data-klatschen-action="wait" disabled>Warten auf ${escapeHtml(currentPlayer().name)}</button></section>`
}

function renderCard() {
  if (!canControl()) return renderPrivateCardBack()
  const card = state.currentCardId ? klatschenCardMap.get(state.currentCardId) : undefined
  if (!card) return renderTurn()
  if (needsTarget(card) && state.selectedTargetIndex === -1) return renderPartnerTargetScreen()
  const revealDisabled = isAuroraTheme() && (performance.now() < auroraRevealUntil || state.openedDetectiveTask) ? ' disabled' : ''
  const nextButton = needsTarget(card)
    ? `<button class="game-button primary klatschen-next-button klatschen-partner-select-button" data-klatschen-action="choose-partner"${revealDisabled}>Partner wählen</button>`
    : `<button class="game-button primary klatschen-next-button" data-klatschen-action="next"${revealDisabled}>Weiter</button>`
  const playerBehindCard = (document.documentElement.dataset.themeChoice === 'green' || isAuroraTheme()) ? `<div class="klatschen-center-controls">${playerTurnMarkup()}</div>` : ''
  return `<section class="klatschen-card-screen">${circleMarkup()}${playerBehindCard}${drawnCardMarkup(card)}${playersButtonMarkup()}${heldCardsMarkup()}${heldCardDialogMarkup()}${playersDialogMarkup()}<div class="klatschen-card-actions"></div>${nextButton}${detectiveTaskDialogMarkup()}</section>`
}

function renderFinished() {
  return `<section class="setup-panel setup-game-panel klatschen-summary"><div class="klatschen-summary-content"><div class="klatschen-summary-message"><h2>Spiel beendet</h2><p>Nochmal oder Feierabend?</p></div><div class="klatschen-summary-actions"><button class="game-button primary blobba-nav-action ipad-pwa-end-button" data-klatschen-action="exit">Beenden</button><button class="game-button primary blobba-nav-action ipad-pwa-end-button" data-klatschen-action="restart">Neustarten</button></div></div></section>`
}

function addPlayerDrinks(playerIndex: number, amount: number) {
  const player = state.players[playerIndex]
  if (!player || amount <= 0) return
  player.drinks += amount
}

function addDrinks(playerIndex: number, amount: number, includePartner = true) {
  const player = state.players[playerIndex]
  if (!player || amount <= 0) return
  addPlayerDrinks(playerIndex, amount)
  if (!includePartner) return
  new Set(player.partnerIds).forEach((partnerId) => {
    const partnerIndex = state.players.findIndex((item) => item.id === partnerId)
    if (partnerIndex >= 0 && partnerIndex !== playerIndex) addPlayerDrinks(partnerIndex, amount)
  })
}

function normalizePartnerGroups(players: KlatschenPlayer[]) {
  const playerIds = new Set(players.map((player) => player.id))
  const connections = new Map(players.map((player) => [player.id, new Set<string>()]))
  players.forEach((player) => {
    const legacyPartnerId = (player as KlatschenPlayer & { partnerPlayerId?: string | null }).partnerPlayerId
    const storedPartnerIds = Array.isArray(player.partnerIds) ? player.partnerIds : []
    ;[...storedPartnerIds, legacyPartnerId].filter((id): id is string => Boolean(id && playerIds.has(id) && id !== player.id)).forEach((id) => {
      connections.get(player.id)?.add(id)
      connections.get(id)?.add(player.id)
    })
    delete (player as KlatschenPlayer & { partnerPlayerId?: string | null }).partnerPlayerId
  })
  const visited = new Set<string>()
  players.forEach((player) => {
    if (visited.has(player.id)) return
    const groupIds: string[] = []
    const queue = [player.id]
    while (queue.length) {
      const id = queue.shift()!
      if (visited.has(id)) continue
      visited.add(id)
      groupIds.push(id)
      connections.get(id)?.forEach((connectedId) => { if (!visited.has(connectedId)) queue.push(connectedId) })
    }
    groupIds.forEach((id) => {
      const member = players.find((candidate) => candidate.id === id)
      if (member) member.partnerIds = groupIds.filter((partnerId) => partnerId !== id)
    })
  })
}

function mergePartnerGroups(owner: KlatschenPlayer, selected: KlatschenPlayer) {
  const memberIds = new Set([owner.id, selected.id, ...owner.partnerIds, ...selected.partnerIds])
  const members = state.players.filter((player) => memberIds.has(player.id))
  members.forEach((member) => {
    member.partnerIds = members.filter((partner) => partner.id !== member.id).map((partner) => partner.id)
  })
  if (!owner.heldCards.includes('clap-partner')) {
    owner.heldCards.push('clap-partner')
  }
}

function applyAutomaticDrinks(card: KlatschenCard) {
  const amount = card.amount ?? 0
  if (card.type === 'drink-self') addDrinks(state.currentPlayerIndex, amount)
  if (card.id === 'all-1') state.players.forEach((_, index) => { addDrinks(index, amount) })
  if (card.id === 'all-except') state.players.forEach((_, index) => { if (index !== state.currentPlayerIndex) addDrinks(index, amount) })
  if (card.id === 'left') addDrinks((state.currentPlayerIndex - 1 + state.players.length) % state.players.length, amount)
  if (card.id === 'right') addDrinks((state.currentPlayerIndex + 1) % state.players.length, amount)
  if (card.exclusiveRole) {
    state.players.forEach((player) => {
      player.heldCards = player.heldCards.filter((cardId) => klatschenCardMap.get(cardId)?.exclusiveRole !== card.exclusiveRole)
    })
    currentPlayer().heldCards.push(card.id)
    return
  }
  if (card.id !== 'clap-partner' && (card.type === 'collectible-action' || card.keepUntilUsed)) currentPlayer().heldCards.push(card.id)
}

function playDrawSoundOnce() {
  if (state.drawIndex <= lastSoundedDrawIndex) return
  lastSoundedDrawIndex = state.drawIndex
  const fullReveal = state.phase === 'card' && canControl() && !matchMedia('(prefers-reduced-motion: reduce)').matches
  // The spectator's card never flips; reduced-motion users hear the unmodified short slide.
  if (!fullReveal) {
    playSound('blobben-card-draw')
    return
  }
  // Start the full cue against the browser's real animation clock, not the
  // click time. A slow layout or busy device can postpone the first frame.
  const inner = root?.querySelector<HTMLElement>('.klatschen-drawn-inner:not(.is-settled)')
  const index = state.drawIndex
  const mountedRoot = root
  if (!inner) { playSound('blobben-card-draw'); return }
  let played = false
  const playTurn = () => {
    if (played) return
    played = true
    if (root !== mountedRoot || state.drawIndex !== index || state.phase !== 'card') return
    playSound('blobben-card-turn')
  }
  const animation = inner.getAnimations?.().find(candidate =>
    (candidate as CSSAnimation).animationName === 'klatschen-draw')
  if (animation) void animation.ready.then(playTurn, playTurn)
  else {
    // Older TV browsers: the animation event is supported even when
    // getAnimations() is not. Keep a fallback so the cue cannot be lost.
    inner.addEventListener('animationstart', playTurn, { once: true })
    window.setTimeout(playTurn, 120)
  }
}

function drawCard() {
  if (!canControl() || state.deck[state.drawIndex] === 'hidden' || dealAnimationActive || state.usedCardsReviewPending || state.detectiveReviewPending || state.phase !== 'turn' || !state.remainingSlots.length) return
  const slotPosition = Math.floor(Math.random() * state.remainingSlots.length)
  state.drawnSlot = state.remainingSlots[slotPosition]!
  state.remainingSlots.splice(slotPosition, 1)
  const deckCardId = state.deck[state.drawIndex++] ?? null
  if (deckCardId === 'vote-random') {
    const voteCards = klatschenCardGroups.find(({ title }) => title === 'Abstimmung')?.cards ?? []
    const usedVoteCardIds = state.usedVoteCardIds ??= []
    const availableVoteCards = unusedOrAll(voteCards, usedVoteCardIds)
    const selectedVoteCard = shuffle(availableVoteCards)[0]
    state.currentCardId = selectedVoteCard?.id ?? null
    if (selectedVoteCard) usedVoteCardIds.push(selectedVoteCard.id)
  }
  else state.currentCardId = deckCardId
  state.selectedTargetIndex = null
  state.currentDetectiveTask = null
  state.currentMindReadingQuestion = null
  state.openedDetectiveTask = false
  state.phase = 'card'
  const card = state.currentCardId ? klatschenCardMap.get(state.currentCardId) : undefined
  if (card?.id === 'green-detective') {
    state.usedDetectiveTaskIds ??= []
    state.currentDetectiveTask = takeUnusedPrompt(greenDetectiveTasks, state.usedDetectiveTaskIds)
    const rounds = state.players.length >= 5 ? 1 : 2
    currentPlayer().detectiveTask = { task: state.currentDetectiveTask, turnsRemaining: rounds * state.players.length, rounds }
  }
  if (card?.id === 'green-mind-reading') {
    state.usedMindReadingQuestionIds ??= []
    state.currentMindReadingQuestion = takeUnusedPrompt(greenMindReadingQuestions, state.usedMindReadingQuestionIds)
  }
  if (card) applyAutomaticDrinks(card)
  render()
  playDrawSoundOnce()
  publish()
}

function selectTarget(index: number) {
  if (!canControl() || state.phase !== 'card' || state.selectedTargetIndex !== -1 || !state.players[index]) return
  const card = state.currentCardId ? klatschenCardMap.get(state.currentCardId) : undefined
  if (!card || !needsTarget(card)) return
  if (card.id === 'clap-partner' && index === state.currentPlayerIndex) return
  if (currentPlayer().partnerIds.includes(state.players[index]!.id)) return
  state.selectedTargetIndex = index
  const owner = currentPlayer()
  const partner = state.players[index]!
  mergePartnerGroups(owner, partner)
  partnerGroupDisplay(owner)
  nextTurn()
}

function nextTurn() {
  if (!canControl() || state.phase !== 'card' || state.openedDetectiveTask) return
  if (!state.remainingSlots.length) {
    state.phase = 'finished'
    playSound('game-finish')
  }
  else {
    state.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length
    state.phase = 'turn'
    state.players.forEach((player) => {
      if (player.detectiveTask && player.detectiveTask.turnsRemaining > 0) player.detectiveTask.turnsRemaining -= 1
    })
    state.detectiveReviewPending = Boolean((currentPlayer().detectiveTask?.turnsRemaining ?? 1) <= 0)
    state.usedCardsReviewPending = usedCardReviewEnabled() && currentPlayer().heldCards.some(isReviewableCard)
    playSound('player-change')
  }
  state.currentCardId = null
  state.drawnSlot = null
  state.selectedTargetIndex = null
  state.currentDetectiveTask = null
  state.currentMindReadingQuestion = null
  state.openedDetectiveTask = false
  render()
  publish()
}

function startDealVisual(duration: number) {
  const circle = root?.querySelector<HTMLElement>('.klatschen-card-circle.is-dealing')
  const cards = circle?.querySelectorAll<HTMLElement>('.klatschen-circle-slot .klatschen-card-back')
  if (!circle || !cards?.length) return
  const mediaDuration = Number.isFinite(duration) && duration > 0 ? duration : DEAL_SOUND_AUDIBLE_DURATION
  const totalDuration = Math.min(mediaDuration, DEAL_SOUND_AUDIBLE_DURATION)
  const cardDuration = cards.length > 1 ? Math.min(DEAL_CARD_DURATION, totalDuration) : totalDuration
  const interval = cards.length > 1 ? (totalDuration - cardDuration) / (cards.length - 1) : 0
  const setDealTiming = (card: HTMLElement, index: number) => {
    card.style.setProperty('--deal-delay', `${index * interval}s`)
    card.style.setProperty('--deal-card-duration', `${cardDuration}s`)
  }
  cards.forEach(setDealTiming)
  circle.querySelectorAll<HTMLElement>('.klatschen-circle-copy .klatschen-card-back').forEach(setDealTiming)
  window.clearTimeout(dealTimer)
  requestAnimationFrame(() => {
    if (!dealAnimationActive) return
    if (!circle.isConnected) { if (root) startDealVisual(duration); return }
    circle.classList.add('is-dealing-active')
    dealTimer = window.setTimeout(() => {
      dealAnimationActive = false
      const currentCircle = root?.querySelector<HTMLElement>('.klatschen-card-circle.is-dealing')
      currentCircle?.classList.remove('is-dealing', 'is-dealing-active')
      currentCircle?.querySelectorAll<HTMLElement>('.klatschen-card-back').forEach((card) => {
        card.style.removeProperty('--deal-delay')
        card.style.removeProperty('--deal-card-duration')
      })
      if (!state.detectiveReviewPending && !state.usedCardsReviewPending && canControl() && !options.actionsLocked?.()) root?.querySelector<HTMLButtonElement>('.klatschen-draw-button')?.removeAttribute('disabled')
    }, Math.ceil(totalDuration * 1000) + 20)
  })
}

function playDealSequence() {
  // Start the synchronized animation even if the device blocks audio.
  // Studio's deal cue is rendered to exactly DEAL_SOUND_AUDIBLE_DURATION.
  playSound('blobben-card-deal')
  startDealVisual(DEAL_SOUND_AUDIBLE_DURATION)
}

function handleClick(event: Event) {
  const target = event.target as HTMLElement
  const nav = target.closest<HTMLButtonElement>('button')
  if (options.actionsLocked?.() && !['players','close-players','settings'].includes(nav?.dataset.klatschenAction ?? '') && nav?.dataset.action !== 'back') return
  if (target.classList.contains('klatschen-players-backdrop')) {
    playSound('panel-close')
    playersDialogOpen = false
    render(); return
  }
  if (target.classList.contains('klatschen-held-dialog-backdrop')) {
    playSound('panel-close')
    state.openedHeldCardId = null
    state.openedHeldCardOwnerId = null
    render(); publish(); return
  }
  const button = target.closest<HTMLButtonElement>('button')
  if (!button) return
  if (button.dataset.klatschenHeld) {
    const owner = state.players.find((player) => player.id === button.dataset.klatschenOwner)
    const isPartnerStatus = button.dataset.klatschenHeld === 'partner-status' && Boolean(owner?.partnerIds.length)
    if (!canControl() || !owner || (!isPartnerStatus && !owner.heldCards.includes(button.dataset.klatschenHeld))) return
    playSound('card-info-open')
    state.openedHeldCardId = button.dataset.klatschenHeld
    state.openedHeldCardOwnerId = owner.id
    render(); publish(); return
  }
  if (button.dataset.klatschenTarget !== undefined) return selectTarget(Number(button.dataset.klatschenTarget))
  const action = button.dataset.klatschenAction
  if (action === 'settings') { playSound('settings-open'); options.onSettings?.(); return }
  if (action === 'detective-open' && canControl() && state.phase === 'card' && state.currentCardId === 'green-detective' && state.currentDetectiveTask) {
    state.openedDetectiveTask = true
    playSound('card-info-open'); render(); publish(); return
  }
  if (action === 'detective-done' && canControl() && state.phase === 'card') {
    state.openedDetectiveTask = false
    playSound('panel-close'); render(); publish(); return
  }
  if (action === 'detective-review-continue' && canControl() && state.phase === 'turn' && state.detectiveReviewPending && currentPlayer().detectiveTask) {
    currentPlayer().detectiveTask = null
    state.detectiveReviewPending = false
    playSound('ui-confirm')
    render(); publish(); return
  }
  if (action === 'used-cards-confirm' && canControl() && state.phase === 'turn' && state.usedCardsReviewPending) {
    {
      const checked = [...(root?.querySelectorAll<HTMLInputElement>('[data-used-card-index]:checked') ?? [])]
        .map((input) => Number(input.dataset.usedCardIndex)).filter(Number.isInteger).sort((a, b) => b - a)
      for (const index of checked) {
        const cardId = currentPlayer().heldCards[index]
        if (cardId && isReviewableCard(cardId)) currentPlayer().heldCards.splice(index, 1)
      }
    }
    state.usedCardsReviewPending = false
    playSound('ui-confirm')
    render(); publish(); return
  }
  if (action === 'players') { playSound('roster-open'); playersDialogOpen = true; render(); return }
  if (action === 'close-players') { playSound('panel-close'); playersDialogOpen = false; render(); return }
  if (action === 'draw') drawCard()
  if (action === 'next') nextTurn()
  if (action === 'choose-partner' && canControl() && state.phase === 'card' && state.currentCardId === 'clap-partner' && eligiblePartnerIndexes(state.players, state.currentPlayerIndex).length > 0) {
    playSound('roster-open')
    state.selectedTargetIndex = -1
    render(); publish()
  }
  if (action === 'cancel-held') { playSound('panel-close'); state.openedHeldCardId = null; state.openedHeldCardOwnerId = null; render(); publish() }
  if (action === 'remove-held' && canControl() && state.openedHeldCardId) {
    const owner = state.players.find((player) => player.id === state.openedHeldCardOwnerId)
    if (!owner) return
    const cardId = state.openedHeldCardId
    if (cardId === 'partner-status') return
    const heldCardIndex = owner.heldCards.indexOf(cardId)
    if (heldCardIndex >= 0) owner.heldCards.splice(heldCardIndex, 1)
    state.openedHeldCardId = null
    state.openedHeldCardOwnerId = null
    playSound('remove-card')
    render(); publish()
  }
  if (action === 'restart') { playSound('ui-back'); options.onRestart?.(); options.onLeave?.(); window.location.hash = 'klatschen-menu' }
  if (action === 'exit') { playSound('ui-back'); options.onLeave?.(); window.location.hash = '' }
  if (button.dataset.action === 'back') { playSound('ui-back'); options.onLeave?.(); window.location.hash = '' }
}

function applyControls() {
  if (!options.localPlayerId && !options.canControlPlayer) return
  const canControlTurn = canControl() && !options.actionsLocked?.()
  root?.querySelectorAll<HTMLButtonElement>('[data-klatschen-action], [data-klatschen-target], [data-klatschen-held]').forEach((button) => {
    if (canControlTurn) return
    if (button.dataset.klatschenAction === 'players' || button.dataset.klatschenAction === 'close-players' || button.dataset.klatschenAction === 'settings') return
    button.disabled = true
  })
}

function positionDrawAnimation() {
  if (!root || state.phase !== 'card' || state.drawnSlot === null) return
  const source = root.querySelectorAll<HTMLElement>('.klatschen-circle-slot')[state.drawnSlot]
  const drawn = root.querySelector<HTMLElement>('.klatschen-drawn-card')
  if (!source || !drawn) return
  const sourceRect = source.getBoundingClientRect()
  const drawnRect = drawn.getBoundingClientRect()
  drawn.style.setProperty('--draw-x', `${sourceRect.left + (sourceRect.width / 2) - drawnRect.left - (drawnRect.width / 2)}px`)
  drawn.style.setProperty('--draw-y', `${sourceRect.top + (sourceRect.height / 2) - drawnRect.top - (drawnRect.height / 2)}px`)
  const scale = sourceRect.width / drawnRect.width
  drawn.style.setProperty('--draw-scale', `${scale}`)
  drawn.style.setProperty('--draw-lift-scale', `${scale * 1.12}`)
}

function fitCurrentPlayerDisplay() {
  const display = root?.querySelector<HTMLElement>('.klatschen-turn')
  const name = display?.querySelector<HTMLElement>(':scope > strong')
  if (!display || !name) return

  name.style.removeProperty('font-size')

  const nameFontSize = Number.parseFloat(window.getComputedStyle(name).fontSize)
  const contentWidth = name.scrollWidth
  const availableWidth = display.clientWidth
  if (!contentWidth || contentWidth <= availableWidth) return

  const scale = (availableWidth / contentWidth) * .98
  name.style.fontSize = `${nameFontSize * scale}px`
}

function positionGameSequence(
  screen: HTMLElement,
  circle: HTMLElement,
  primaryButton: HTMLElement,
  heldCards: HTMLElement,
  slots: NodeListOf<HTMLElement>,
) {
  const playersButton = screen.querySelector<HTMLElement>('.klatschen-players-button')
  if (!playersButton || !slots.length) return null

  circle.style.removeProperty('top')
  const screenRect = screen.getBoundingClientRect()
  const screenStyle = window.getComputedStyle(screen)
  const innerBottom = screenRect.bottom - (Number.parseFloat(screenStyle.borderBottomWidth) || 0)
  const slotRects = [...slots].map((slot) => slot.getBoundingClientRect())
  const naturalCircleTop = Math.min(...slotRects.map((rect) => rect.top))
  const circleHeight = Math.max(...slotRects.map((rect) => rect.bottom)) - naturalCircleTop
  const effectCards = heldCards.querySelectorAll<HTMLElement>('.klatschen-effect-slot')
  const heldBottom = effectCards.length
    ? Math.max(...[...effectCards].map((card) => card.getBoundingClientRect().bottom))
    : heldCards.getBoundingClientRect().bottom
  const primaryHeight = primaryButton.getBoundingClientRect().height
  const playersHeight = playersButton.getBoundingClientRect().height
  const gap = Math.max(0, (innerBottom - heldBottom - circleHeight - primaryHeight - playersHeight) / 4)
  const circleTop = heldBottom + gap
  const circleAnchorTop = circle.getBoundingClientRect().top - screenRect.top

  screen.style.setProperty('--blobben-vertical-gap', `${gap}px`)
  circle.style.top = `${circleAnchorTop + circleTop - naturalCircleTop}px`
  primaryButton.style.top = `${circleTop + circleHeight + gap - screenRect.top}px`
  playersButton.style.top = `${circleTop + circleHeight + gap + primaryHeight + gap - screenRect.top}px`

  return { circleTop, circleBottom: circleTop + circleHeight }
}

function positionMiddleLayout() {
  const screen = root?.querySelector<HTMLElement>('.klatschen-play-screen, .klatschen-card-screen')
  const circle = screen?.querySelector<HTMLElement>('.klatschen-card-circle')
  const turn = screen?.querySelector<HTMLElement>('.klatschen-turn')
  const avatar = turn?.querySelector<HTMLElement>(':scope > .klatschen-avatar')
  const name = turn?.querySelector<HTMLElement>(':scope > strong')
  const drawButton = screen?.querySelector<HTMLElement>('.klatschen-draw-button, .klatschen-next-button')
  const heldCards = screen?.querySelector<HTMLElement>('.klatschen-held-cards')
  const slots = screen?.querySelectorAll<HTMLElement>('.klatschen-circle-slot')
  if (!screen || !circle || !turn || !avatar || !name || !drawButton || !heldCards || !slots?.length) return

  avatar.style.removeProperty('width')
  avatar.style.removeProperty('height')
  const screenRect = screen.getBoundingClientRect()
  const sequence = positionGameSequence(screen, circle, drawButton, heldCards, slots)
  if (!sequence) return

  const turnStyle = window.getComputedStyle(turn)
  const turnGap = Number.parseFloat(turnStyle.rowGap || turnStyle.gap) || 0
  const naturalAvatarSize = avatar.getBoundingClientRect().width
  const previousNaturalAvatarSize = naturalAvatarSize / .8
  const freeCircleDiameter = turn.clientWidth
  const maximumPreviousAvatarSize = Math.max(34, freeCircleDiameter - name.getBoundingClientRect().height - turnGap - 12)
  const previousAvatarSize = Math.min(previousNaturalAvatarSize, maximumPreviousAvatarSize)
  const avatarSize = previousAvatarSize * .8
  avatar.style.width = `${avatarSize}px`
  avatar.style.height = `${avatarSize}px`

  const circleCenter = ((sequence.circleTop + sequence.circleBottom) / 2) - screenRect.top
  const previousTurnHeight = turn.getBoundingClientRect().height + (previousAvatarSize - avatarSize)
  const turnTop = circleCenter - (previousTurnHeight / 2)
  turn.style.top = `${turnTop}px`

}

function positionNextButton() {
  const screen = root?.querySelector<HTMLElement>('.klatschen-card-screen')
  const nextButton = root?.querySelector<HTMLElement>('.klatschen-next-button')
  const circle = screen?.querySelector<HTMLElement>('.klatschen-card-circle')
  const drawnCard = screen?.querySelector<HTMLElement>('.klatschen-drawn-card')
  const heldCards = screen?.querySelector<HTMLElement>('.klatschen-held-cards')
  const slots = screen?.querySelectorAll<HTMLElement>('.klatschen-circle-slot')
  if (!screen || !nextButton || !circle || !heldCards || !slots?.length) return
  const screenRect = screen.getBoundingClientRect()
  const sequence = positionGameSequence(screen, circle, nextButton, heldCards, slots)
  if (drawnCard && sequence) drawnCard.style.top = `${((sequence.circleTop + sequence.circleBottom) / 2) - screenRect.top}px`
}

function fitLandscapeCardText() {
  const front = root?.querySelector<HTMLElement>('.klatschen-drawn-front')
  if (!front) return
  const copy = front.querySelector<HTMLElement>('.aurora-card-copy')
  if (copy) {
    // Scale only when the text zone genuinely overflows. Keep the header,
    // artwork and player footer in the same position on every Aurora card.
    const texts = Array.from(copy.querySelectorAll<HTMLElement>('p,small'))
    texts.forEach((element) => element.style.removeProperty('font-size'))
    const sizes = texts.map((element) => Number.parseFloat(getComputedStyle(element).fontSize))
    for (let scale = .98; copy.scrollHeight > copy.clientHeight + 1 && scale >= .74; scale -= .03) {
      texts.forEach((element, index) => {
        element.style.fontSize = `${Math.min(sizes[index], Math.max(12, sizes[index] * scale))}px`
      })
    }
    // Extremely compact landscape layouts and enlarged text can still
    // scroll within the copy region rather than clipping the instructions.
    return
  }
  const text = front.querySelector<HTMLElement>('p')
  const suggestion = front.querySelector<HTMLElement>('small')
  if (!text) return
  text.style.removeProperty('font-size')
  suggestion?.style.removeProperty('font-size')
  const textSize = Number.parseFloat(getComputedStyle(text).fontSize)
  const suggestionSize = suggestion ? Number.parseFloat(getComputedStyle(suggestion).fontSize) : 0
  // Keep the card and icon in place; reduce text only when the full copy does not fit.
  for (let scale = .98; front.scrollHeight > front.clientHeight && scale >= .4; scale -= .02) {
    text.style.fontSize = `${textSize * scale}px`
    if (suggestion) suggestion.style.fontSize = `${suggestionSize * scale}px`
  }
}

function updateMiddleLayout() {
  fitLandscapeCardText()
  if (window.matchMedia('(orientation: landscape)').matches) {
    root?.querySelectorAll<HTMLElement>('.klatschen-card-circle, .klatschen-turn, .klatschen-draw-button, .klatschen-next-button, .klatschen-players-button, .klatschen-drawn-card').forEach((element) => element.style.removeProperty('top'))
    const avatar = root?.querySelector<HTMLElement>('.klatschen-turn > .klatschen-avatar')
    avatar?.style.removeProperty('width')
    avatar?.style.removeProperty('height')
    root?.querySelector<HTMLElement>('.klatschen-turn')?.style.removeProperty('bottom')
    if (isAuroraTheme()) {
      // Compact landscape reserves complete left/right regions in CSS.
      // Keep card geometry responsive when rotating from a larger viewport.
      root?.querySelector<HTMLElement>('.klatschen-turn')?.style.removeProperty('width')
      root?.querySelector<HTMLElement>('.klatschen-drawn-card')?.style.removeProperty('width')
      fitCurrentPlayerDisplay()
      fitLandscapeCardText()
      return
    }
    fitCurrentPlayerDisplay()
    const screen = root?.querySelector<HTMLElement>('.klatschen-play-screen, .klatschen-card-screen')
    const turn = screen?.querySelector<HTMLElement>('.klatschen-turn')
    const controls = turn?.parentElement
    const button = screen?.querySelector<HTMLElement>('.klatschen-draw-button, .klatschen-next-button')
    const effectSlots = screen?.querySelectorAll<HTMLElement>('.klatschen-held-cards .klatschen-effect-slot')
    const name = turn?.querySelector<HTMLElement>(':scope > strong')
    if (turn && controls && button && effectSlots?.length && avatar && name) {
      const slotsBottom = Math.max(...Array.from(effectSlots, (slot) => slot.getBoundingClientRect().bottom))
      const buttonTop = button.getBoundingClientRect().top
      const controlsRect = controls.getBoundingClientRect()
      turn.style.top = `${slotsBottom - controlsRect.top}px`
      turn.style.bottom = `${controlsRect.bottom - buttonTop}px`
      const gap = Number.parseFloat(getComputedStyle(turn).rowGap) || 0
      const availableGroupHeight = Math.max(0, buttonTop - slotsBottom)
      const availableAvatarHeight = Math.max(0, availableGroupHeight - name.getBoundingClientRect().height - gap)
      let avatarSize = Math.min(avatar.getBoundingClientRect().width, availableAvatarHeight)
      if (isAuroraTheme()) {
        // The landscape layout has the card ring on the left and the player
        // on the right. Reveal the card over that player, not the empty ring.
        const cardWidth = Math.max(70, Math.min(window.innerHeight * .4, window.innerWidth * .38, 260, Math.max(70, (availableGroupHeight - 4) * 5 / 7)))
        turn.style.width = `${Math.max(58, cardWidth - 10)}px`
        fitCurrentPlayerDisplay()
        avatarSize = Math.min(avatarSize, cardWidth - 16)
        const drawn = screen?.querySelector<HTMLElement>('.klatschen-drawn-card')
        if (drawn && screen) {
          drawn.style.width = `${cardWidth}px`
          drawn.style.top = `${(slotsBottom + buttonTop) / 2 - screen.getBoundingClientRect().top}px`
          fitLandscapeCardText()
        }
      }
      avatar.style.width = `${avatarSize}px`
      avatar.style.height = `${avatarSize}px`
    }
    return
  }
  root?.querySelector<HTMLElement>('.klatschen-turn')?.style.removeProperty('bottom')
  if (isAuroraTheme()) {
    root?.querySelector<HTMLElement>('.klatschen-turn')?.style.removeProperty('width')
    root?.querySelector<HTMLElement>('.klatschen-drawn-card')?.style.removeProperty('width')
  }
  fitCurrentPlayerDisplay()
  positionMiddleLayout()
  positionNextButton()
}

function removeRevealedCardBack() {
  window.clearTimeout(revealTimer)
  if (state.phase !== 'card' || !canControl()) return
  if (isAuroraTheme()) {
    const finish = () => {
      root?.querySelector('.klatschen-drawn-back')?.remove()
      const button = root?.querySelector<HTMLButtonElement>('.klatschen-next-button')
      if (button && canControl() && !options.actionsLocked?.() && !state.openedDetectiveTask) button.disabled = false
    }
    const remaining = Math.max(0, auroraRevealUntil - performance.now())
    if (remaining > 0) revealTimer = window.setTimeout(finish, remaining)
    else finish()
    return
  }
  revealTimer = window.setTimeout(() => {
    root?.querySelector('.klatschen-drawn-back')?.remove()
  }, 900)
}

function render() {
  if (!root) return
  if (isAuroraTheme()) {
    if (state.phase === 'card' && state.drawIndex > lastAnimatedDrawIndex) {
      auroraRevealUntil = performance.now() + (matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 900)
    }
    // Warm the next player's actual skin before it needs to be revealed.
    for (const player of state.players) {
      if (!player.avatar) continue
      const src = avatarDisplaySource(player.avatar, Boolean(options.canControlPlayer || options.localPlayerId))
      if (!auroraPreloadedAvatars.has(src)) {
        const image = new Image()
        image.src = src
        auroraPreloadedAvatars.set(src, image)
      }
    }
  }
  const content = state.phase === 'rule' || state.phase === 'turn' ? renderTurn() : state.phase === 'card' ? renderCard() : renderFinished()
  const isFinished = state.phase === 'finished'
  const reused = isAuroraTheme() && !isFinished && !dealAnimationActive
    && reconcileAuroraBoard(root, content, () => {
      const button = root?.querySelector<HTMLButtonElement>('.klatschen-draw-button')
      if (button && state.phase === 'turn' && canControl() && !options.actionsLocked?.() && !dealAnimationActive
        && !state.detectiveReviewPending && !state.usedCardsReviewPending) button.disabled = false
    })
  if (reused) {
    // Aurora's board is kept mounted during draw/continue; do not rebuild it.
  } else if (isFinished) {
    root.innerHTML = `<div class="busfahrer-shell setup-shell klatschen-shell is-finished"><section class="setup-stage"><div class="setup-stack"><h1 class="setup-title">BLOBBEN</h1>${content}</div></section></div>`
  } else {
    const rightButton = usesIllustratedCards() || options.onSettings
      ? `<button class="restart-button blobba-nav-action ipad-pwa-header-button header-icon-button" type="button" data-klatschen-action="settings" aria-label="Einstellungen" title="Einstellungen">${headerIcon('settings')}</button>`
      : '<button class="restart-button blobba-nav-action ipad-pwa-header-button" type="button" data-klatschen-action="restart">Neu starten</button>'
    const tvHeader = isAuroraTheme() && document.documentElement.dataset.tv === 'true'
    const globalRule = usesIllustratedCards()
      ? '<div class="klatschen-global-rule">Sag nicht „Trinken“ – sag „blobben“.</div>'
      : '<div class="klatschen-global-rule">Sag nicht „Alkohol“ – sag „blobben“.</div>'
    const header = `<header class="busfahrer-header"><button class="back-button bus-back blobba-nav-action ipad-pwa-header-button header-icon-button" type="button" data-action="back" aria-label="Beenden" title="Beenden">${headerIcon('exit')}</button><div><p>BLOBBA präsentiert</p><h1>BLOBBEN</h1>${tvHeader ? globalRule : ''}</div>${rightButton}</header>`
    root.innerHTML = `<div class="busfahrer-shell klatschen-shell">${header}${tvHeader ? '' : globalRule}<div class="klatschen-stage">${content}</div></div>`
  }
  // Apply blur directly to the board siblings; the dialog remains sharp.
  root.querySelector('.klatschen-play-screen, .klatschen-card-screen')?.classList.toggle('is-players-dialog-open', playersDialogOpen)
  updateMiddleLayout()
  positionDrawAnimation()
  window.cancelAnimationFrame(layoutFrame ?? 0)
  layoutFrame = window.requestAnimationFrame(() => {
    updateMiddleLayout()
    positionDrawAnimation()
  })
  removeRevealedCardBack()
  applyControls()
  if (state.phase === 'card') lastAnimatedDrawIndex = Math.max(lastAnimatedDrawIndex, state.drawIndex)
}

export function getKlatschenState() {
  return structuredClone(state)
}

export function restartKlatschenGame() {
  if (!root || !state.players.length) return
  window.clearTimeout(revealTimer)
  window.clearTimeout(dealTimer)
  stopSound('blobben-card-deal')
  stopSound('blobben-card-turn')
  stopSound('blobben-card-draw')
  const players = state.players.map(({ id, name, avatar, avatarColor }) => ({ id, name, avatar, avatarColor }))
  partnerGroupIdentityByPlayer.clear()
  nextPartnerGroupIndex = 0
  playersDialogOpen = false
  dealAnimationActive = true
  state = createState(players)
  lastSoundedDrawIndex = state.drawIndex
  lastAnimatedDrawIndex = 0
  render()
  playDealSequence()
  publish()
}

function defaultKlatschenPlayerName(index: number) {
  return `${document.documentElement.lang === 'en' ? 'Player' : 'Spieler'} ${index + 1}`
}

export function applyKlatschenState(nextState: KlatschenGameState) {
  const previous = root ? structuredClone(state) : null
  const startsDeal = previous?.phase === 'rule' && nextState.phase === 'turn'
  if (startsDeal) dealAnimationActive = true
  state = structuredClone(nextState)
  state.players.forEach((player, index) => {
    player.name = player.name.trim() || defaultKlatschenPlayerName(index)
    player.heldCards ??= []
    player.partnerIds ??= []
    player.detectiveTask ??= null
  })
  state.currentDetectiveTask ??= null
  state.currentMindReadingQuestion ??= null
  state.openedDetectiveTask ??= false
  state.usedDetectiveTaskIds ??= []
  state.usedMindReadingQuestionIds ??= []
  state.usedVoteCardIds ??= []
  state.detectiveReviewPending ??= false
  normalizePartnerGroups(state.players)
  state.openedHeldCardId ??= null
  state.openedHeldCardOwnerId ??= null
  render()
  if (!previous) return
  if (startsDeal) playDealSequence()
  if (state.drawIndex > previous.drawIndex) {
    playDrawSoundOnce()
  }
  const heldCount = state.players.reduce((sum, player) => sum + player.heldCards.length, 0)
  const previousHeldCount = previous.players.reduce((sum, player) => sum + player.heldCards.length, 0)
  if (heldCount > previousHeldCount && state.drawIndex === previous.drawIndex) playSound('collect-card')
  if (state.currentPlayerIndex !== previous.currentPlayerIndex) playSound('player-change')
  if (state.phase === 'finished' && previous.phase !== 'finished') playSound('game-finish')
}

export function mountKlatschen(target: HTMLElement, players: KlatschenPlayerSetup[], gameOptions: KlatschenOptions = {}) {
  root = target
  auroraRevealUntil = 0
  auroraPreloadedAvatars.clear()
  playersDialogOpen = false
  partnerGroupIdentityByPlayer.clear()
  nextPartnerGroupIndex = 0
  options = gameOptions
  state = gameOptions.initialState ? structuredClone(gameOptions.initialState) : createState(players)
  const shouldStartImmediately = !gameOptions.initialState || state.phase === 'rule'
  if (state.phase === 'rule') state.phase = 'turn'
  dealAnimationActive = shouldStartImmediately
  state.players.forEach((player, index) => {
    player.name = player.name.trim() || defaultKlatschenPlayerName(index)
    player.heldCards ??= []
    player.partnerIds ??= []
    player.detectiveTask ??= null
  })
  state.currentDetectiveTask ??= null
  state.currentMindReadingQuestion ??= null
  state.openedDetectiveTask ??= false
  state.usedDetectiveTaskIds ??= []
  state.usedMindReadingQuestionIds ??= []
  state.usedVoteCardIds ??= []
  state.detectiveReviewPending ??= false
  normalizePartnerGroups(state.players)
  state.openedHeldCardId ??= null
  state.openedHeldCardOwnerId ??= null
  lastSoundedDrawIndex = state.drawIndex
  lastAnimatedDrawIndex = state.phase === 'card' ? state.drawIndex : 0
  root.addEventListener('click', handleClick)
  window.addEventListener('resize', updateMiddleLayout)
  render()
  const startInitialDeal = () => {
    document.removeEventListener('blobba:page-transition-complete', handleTransitionComplete)
    dealTimer = window.setTimeout(playDealSequence, 300)
  }
  const handleTransitionComplete = () => startInitialDeal()
  if (shouldStartImmediately) {
    if (gameOptions.deferInitialDealUntilTransition) document.addEventListener('blobba:page-transition-complete', handleTransitionComplete, { once: true })
    else playDealSequence()
  }
  return () => { window.clearTimeout(revealTimer); window.clearTimeout(dealTimer); window.cancelAnimationFrame(layoutFrame ?? 0); document.removeEventListener('blobba:page-transition-complete', handleTransitionComplete); stopSound('blobben-card-deal'); stopSound('blobben-card-turn'); stopSound('blobben-card-draw'); dealAnimationActive = false; root?.removeEventListener('click', handleClick); window.removeEventListener('resize', updateMiddleLayout); root = null; options = {}; auroraPreloadedAvatars.clear(); auroraRevealUntil = 0 }
}
