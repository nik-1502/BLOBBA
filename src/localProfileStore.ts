export type StoredProfile = { id: string; name: string; avatarId: string | null }
export type ProfileStore = { profiles: StoredProfile[]; activeProfileId: string; lastUsedProfileIds: string[] }

export const PROFILE_STORAGE_KEY = 'blobba.profiles.v1'
const PREVIOUS_PROFILE_STORAGE_KEY = 'getdrunk.profiles.v1'

type ProfileStorage = Pick<Storage, 'getItem' | 'setItem'>

export function readLocalProfileStore(storage: ProfileStorage, validAvatarIds: ReadonlySet<string>, defaultAvatarId: string, createId: () => string): ProfileStore {
  function defaultStore(): ProfileStore {
    const profile = { id: createId(), name: '', avatarId: defaultAvatarId }
    return { profiles: [profile], activeProfileId: profile.id, lastUsedProfileIds: [profile.id] }
  }
  try {
    const storedProfiles = storage.getItem(PROFILE_STORAGE_KEY) ?? storage.getItem(PREVIOUS_PROFILE_STORAGE_KEY)
    if (storedProfiles && !storage.getItem(PROFILE_STORAGE_KEY)) storage.setItem(PROFILE_STORAGE_KEY, storedProfiles)
    const parsed = JSON.parse(storedProfiles ?? '') as Partial<ProfileStore>
    const seenIds = new Set<string>()
    const profiles = Array.isArray(parsed.profiles)
      ? parsed.profiles.filter((profile): profile is StoredProfile => {
          if (!profile || typeof profile.id !== 'string' || !profile.id || typeof profile.name !== 'string' || seenIds.has(profile.id)) return false
          seenIds.add(profile.id)
          return true
        }).map((profile) => ({ ...profile, avatarId: profile.avatarId && validAvatarIds.has(profile.avatarId) ? profile.avatarId : defaultAvatarId }))
      : []
    if (!profiles.length) return defaultStore()
    const activeProfileId = profiles.some((profile) => profile.id === parsed.activeProfileId) ? parsed.activeProfileId! : profiles[0]!.id
    const lastUsedProfileIds = Array.isArray(parsed.lastUsedProfileIds)
      ? [...new Set(parsed.lastUsedProfileIds.filter((id): id is string => typeof id === 'string' && profiles.some((profile) => profile.id === id)))]
      : []
    return { profiles, activeProfileId, lastUsedProfileIds: lastUsedProfileIds.length ? lastUsedProfileIds : [activeProfileId] }
  } catch {
    return defaultStore()
  }
}

export function saveLocalProfileStore(storage: ProfileStorage, store: ProfileStore) {
  try {
    storage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(store))
    return true
  } catch {
    return false
  }
}
