/** Escape all plain text before it enters a template string or attribute. */
export function escapeHtml(value: unknown): string {
  return String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;')
}

/** Avatar colors are generated from a fixed hex palette, never arbitrary CSS. */
export function safeColor(value: unknown, fallback = '#8793a5'): string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback
}

export function safeCount(value: unknown, maximum = Number.MAX_SAFE_INTEGER): number {
  return typeof value === 'number' && Number.isSafeInteger(value) ? Math.min(maximum, Math.max(0, value)) : 0
}

/** Resolve an asset to its current bundled URL; never return a remote URL.
 * Match the filename too, allowing production/preview builds with different
 * base paths to display the same existing avatar artwork. */
export function knownAsset(source: unknown, assets: readonly { src: string }[]): string {
  if (typeof source !== 'string' || /[<>"'\s]/.test(source)) return ''
  const exact = assets.find(asset => asset.src === source)
  if (exact) return exact.src
  const name = source.split('/').at(-1)
  if (!name || !/^[\w.%-]+$/.test(name)) return ''
  return assets.find(asset => asset.src.split('/').at(-1) === name)?.src ?? ''
}

const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value))
const integer = (value: unknown, min = 0, max = 1000000) => typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
const text = (value: unknown) => typeof value === 'string'
const nullableText = (value: unknown) => value == null || text(value)
const list = (value: unknown, predicate: (item: unknown) => boolean, max = 10000) => Array.isArray(value) && value.length <= max && value.every(predicate)
const texts = (value: unknown) => list(value, text)
const optionalTexts = (value: unknown) => value == null || texts(value)
const flag = (value: unknown) => typeof value === 'boolean'
const optionalFlag = (value: unknown) => value == null || flag(value)

function playerBase(value: unknown): value is Record<string, unknown> {
  return record(value) && text(value.id) && text(value.name) && text(value.avatar) && text(value.avatarColor) && integer(value.drinks)
}
function busCard(value: unknown) {
  return record(value) && text(value.id) && integer(value.value, 7, 14) && integer(value.numericValue, 7, 14)
    && text(value.label) && text(value.symbol) && text(value.suitLabel)
    && ['red', 'blue'].includes(String(value.color)) && ['heart', 'diamond', 'star', 'moon'].includes(String(value.suit))
}

/** A structurally invalid remote state must never replace a playable board.
 * Markup escaping/asset allowlists are still applied separately to valid strings. */
export function validGameSnapshot(value: unknown, gameKey: string): boolean {
  if (!record(value)) return false
  if (gameKey === 'klatschen') {
    const players = value.players
    const deck = value.deck
    return Array.isArray(players) && players.length >= 1 && players.length <= 20
      && players.every(p => playerBase(p) && list(p.heldCards, text) && list(p.partnerIds, text)
        && (p.detectiveTask == null || (record(p.detectiveTask) && text(p.detectiveTask.task)
          && integer(p.detectiveTask.turnsRemaining) && integer(p.detectiveTask.rounds))))
      && ['rule', 'turn', 'card', 'finished'].includes(String(value.phase))
      && integer(value.currentPlayerIndex, 0, players.length - 1)
      && Array.isArray(deck) && texts(deck) && integer(value.drawIndex, 0, deck.length)
      && list(value.remainingSlots, slot => integer(slot, 0, deck.length - 1))
      && (value.drawnSlot == null || integer(value.drawnSlot, 0, deck.length - 1))
      && (value.phase !== 'card' || value.drawnSlot != null)
      && (value.selectedTargetIndex == null || integer(value.selectedTargetIndex, -1, players.length - 1))
      && ['currentCardId','openedHeldCardId','openedHeldCardOwnerId','currentDetectiveTask','currentMindReadingQuestion'].every(k => nullableText(value[k]))
      && ['openedDetectiveTask','usedCardsReviewPending','detectiveReviewPending'].every(k => optionalFlag(value[k]))
      && ['usedDetectiveTaskIds','usedMindReadingQuestionIds','usedVoteCardIds'].every(k => optionalTexts(value[k]))
  }
  const players = value.gamePlayers
  const feedback = value.feedback
  const decision = value.pyramidDecision
  return Array.isArray(players) && players.length >= 1 && players.length <= 20
    && players.every(p => playerBase(p) && list(p.hand, busCard) && list(p.questionResults, flag))
    && ['player-intro', 'questions', 'pyramid', 'summary', 'bus', 'final'].includes(String(value.phase))
    && integer(value.currentPlayerIndex, 0, players.length - 1) && integer(value.busDriverIndex, 0, players.length - 1)
    && (value.busRoundLength == null || [4,5,6].includes(Number(value.busRoundLength)) && typeof value.busRoundLength === 'number')
    && integer(value.questionIndex, 0, 3) && integer(value.pyramidProgress, 0, 10) && integer(value.busProgress, 0, 6)
    && ['deck','hand','pyramidCards','busCards','busfahrerUsedCards'].every(k => list(value[k], busCard))
    && (value.phase !== 'questions' || (Array.isArray(value.hand) && typeof value.questionIndex === 'number'
      && value.hand.length >= value.questionIndex + (value.answered ? 1 : 0)))
    && (value.phase !== 'pyramid' || (Array.isArray(value.pyramidCards) && value.pyramidCards.length === 10))
    && (value.phase !== 'bus' || (Array.isArray(value.busCards) && typeof value.busProgress === 'number'
      && value.busProgress <= value.busCards.length && value.busCards.length <= 6
      && (value.busRoundLength == null || value.busProgress <= Number(value.busRoundLength))))
    && list(value.questionResults, flag) && list(value.pyramidHits, hit => integer(hit, 0, 9))
    && text(value.finalResult) && record(feedback) && text(feedback.text)
    && ['success', 'error', 'info'].includes(String(feedback.kind))
    && nullableText(feedback.playerName) && (feedback.drinks == null || integer(feedback.drinks))
    && (decision == null || (record(decision) && text(decision.cardId) && text(decision.label) && integer(decision.drinks)
      && ['offer', 'target'].includes(String(decision.step))))
    && ['answered','busFailed','busLost','busFeedbackPending'].every(k => flag(value[k]))
}
