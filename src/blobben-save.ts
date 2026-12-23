import { klatschenCardMap } from './games/klatschen/klatschenCards.ts'
import type { KlatschenGameState } from './games/klatschen/KlatschenGame.ts'
import { validGameSnapshot } from './safeMarkup.ts'

type StoredRound = { state: KlatschenGameState; avatarIds: (string | null)[]; freshTransfer: boolean }

export function validOfflineBlobbenState(value: unknown): value is KlatschenGameState {
  if (!validGameSnapshot(value, 'klatschen')) return false
  const state = value as KlatschenGameState
  if (state.phase === 'finished' || state.deck.length === 0 || state.deck.includes('hidden')) return false
  if (state.deck.some(id => id !== 'vote-random' && !klatschenCardMap.has(id))) return false
  if (new Set(state.remainingSlots).size !== state.remainingSlots.length || state.drawIndex + state.remainingSlots.length !== state.deck.length) return false
  if (state.phase === 'card' && (!state.currentCardId || !klatschenCardMap.has(state.currentCardId) || state.drawnSlot == null || state.remainingSlots.includes(state.drawnSlot))) return false
  return true
}

/** Read the persisted round defensively. Support old saves whose optional
 * action-card arrays and mission/count fields predate the current schema.
 * A damaged/partial online projection must never mount as an offline game. */
export function decodeBlobbenSave(raw: string | null): StoredRound | null {
  try {
    const saved = JSON.parse(raw ?? 'null') as { state?: KlatschenGameState; avatarIds?: unknown; freshTransfer?: unknown } | null
    if (!saved?.state || !Array.isArray(saved.state.players)) return null
    const state = saved.state
    for (const p of state.players) {
      if (!p || typeof p !== 'object') return null
      p.heldCards ??= []
      p.partnerIds ??= []
      p.drinks ??= 0
    }
    const freshTransfer = saved.freshTransfer === true
    if (!validOfflineBlobbenState(state) || (state.drawIndex === 0 && !freshTransfer)) return null
    const avatarIds = Array.isArray(saved.avatarIds) ? saved.avatarIds.map(id => typeof id === 'string' ? id : null) : []
    return { state, avatarIds, freshTransfer }
  } catch {
    return null
  }
}
