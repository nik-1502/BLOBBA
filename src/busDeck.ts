/** Four question cards per player, ten pyramid cards, and at least one full
 * final bus attempt must fit in the initial deck. Larger groups retain the
 * historical minimum of two packs. */
export function minimumBusDeckCount(players: number, cardsPerPack: number, busCards: number): number {
  return Math.max(players >= 6 ? 2 : 1, Math.ceil((players * 4 + 10 + busCards) / cardsPerPack))
}

/** Online devices follow the host's round length, never their local setting.
 * Older snapshots default to standard unless six revealed cards require hard. */
export function sharedBusRoundLength(value: unknown, progress = 0): 4 | 5 | 6 {
  return value === 4 || value === 5 || value === 6 ? value : progress >= 6 ? 6 : 5
}
