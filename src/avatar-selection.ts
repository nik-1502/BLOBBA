/** Prefer unused images in the active theme; only reuse after exhausting them.
 * Injecting the random source lets tests verify selection without relying on luck. */
export function chooseRandomAvatar<T extends { id: string }>(
  collection: readonly T[], usedIds: Iterable<string | null | undefined>, random = Math.random,
): T | undefined {
  const used = new Set(usedIds)
  const unused = collection.filter((avatar) => !used.has(avatar.id))
  const pool = unused.length ? unused : collection
  return pool[Math.floor(random() * pool.length)]
}

/** Keep the preferred collection, but make other unique artwork available when
 * every preferred image is already reserved in this lobby. */
export function lobbyAvatarChoices<T extends { id: string }>(
  preferred: readonly T[], all: readonly T[], taken: ReadonlySet<string>,
): readonly T[] {
  return preferred.some((avatar) => !taken.has(avatar.id)) ? preferred : all
}
