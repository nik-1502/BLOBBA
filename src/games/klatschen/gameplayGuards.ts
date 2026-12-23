/** A custom preset can become empty when there aren't enough players for
 * Blobb-Partner cards. Preserve nonempty presets; provide one basic card
 * when the actual generated deck would otherwise be impossible to play. */
export function nonEmptyDeck(cards: readonly string[]): string[] {
  return cards.length ? [...cards] : ['self-1']
}

export function eligiblePartnerIndexes<T extends {id: string; partnerIds: readonly string[]}>(players: readonly T[], activeIndex: number): number[] {
  const active = players[activeIndex]
  if (!active) return []
  return players.flatMap((player, index) => index !== activeIndex && !active.partnerIds.includes(player.id) ? [index] : [])
}

/** Repeat only after the finite question collection has been exhausted. */
export function unusedOrAll<T extends { id: string }>(cards: readonly T[], usedIds: readonly string[]): T[] {
  const unused = cards.filter(card => !usedIds.includes(card.id))
  return unused.length ? unused : [...cards]
}
