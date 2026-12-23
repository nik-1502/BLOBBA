import { validGameSnapshot } from './safeMarkup.ts'
import type { RealtimeChannel, Session, User } from '@supabase/supabase-js'
import { greenDetectiveTasks } from './games/klatschen/greenSpecialCardContent.ts'
import { isSupabaseConfigured, supabase } from './supabase.ts'

export type OnlineMember = {
  id: string
  group_id: string
  user_id: string
  slot_id: string
  name: string
  avatar_id: string | null
  is_host: boolean
}

export type OnlineGroup = {
  id: string
  host_user_id: string
  invite_code: string
  status: 'lobby' | 'playing' | 'finished'
  game_key: string
  is_hybrid?: boolean
  game_state: unknown | null
}

export type OnlineSlot = { id: string; name: string; avatar: string; avatarColor: string }
export type OnlineInvitation = {
  status: OnlineGroup['status']
  game_key: string
  slots: OnlineSlot[]
  own_slot_id: string | null
  is_hybrid: boolean
  taken_avatar_ids: string[]
  group_id?: string
}

export type OnlineGroupSnapshot = {
  group: OnlineGroup
  members: OnlineMember[]
}

function requireClient() {
  if (!supabase) throw new Error('Supabase ist nicht konfiguriert.')
  return supabase
}

export function onlineAvailable() {
  return isSupabaseConfigured && Boolean(supabase)
}

export async function getSession() {
  if (!supabase) return null
  const { data, error } = await supabase.auth.getSession()
  if (error) throw error
  return data.session
}

export function onAuthChanged(callback: (session: Session | null) => void) {
  if (!supabase) return () => {}
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    callback(session)
  })
  return () => data.subscription.unsubscribe()
}

/** Creates an authenticated guest only when the player starts an online action.
 * Supabase guests use a normal authenticated JWT and the same room RLS as
 * permanent accounts, but no email/password or personal contact data. */
export async function signInAsGuest() {
  const { data, error } = await requireClient().auth.signInAnonymously()
  if (error) {
    if (error.code === 'anonymous_provider_disabled') throw new Error('Gastzugang ist auf dem Server noch nicht freigeschaltet.')
    if (error.status === 429) throw new Error('Zu viele Versuche. Bitte warte kurz und versuche es erneut.')
    throw error
  }
  if (!data.session) throw new Error('Gastzugang konnte nicht gestartet werden.')
  return data.session
}

export async function signOut() {
  const { error } = await requireClient().auth.signOut()
  if (error) console.error('[Auth] signOut error', error)
  if (error) throw error
}

export async function saveRemoteProfile(user: User, name: string, avatarId: string | null) {
  const { error } = await requireClient().from('user_profiles').upsert({
    user_id: user.id,
    email: user.email ?? '',
    name,
    avatar_id: avatarId,
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
}

export async function loadRemoteProfile(userId: string) {
  const { data, error } = await requireClient()
    .from('user_profiles')
    .select('name, avatar_id')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw error
  return data as { name: string; avatar_id: string | null } | null
}

// Composite RPC results may be represented as a row or a one-row array by
// different PostgREST versions; validate before using any group identifiers.
function parseGroupResult(data: unknown): OnlineGroup {
  const group = Array.isArray(data) && data.length === 1 ? data[0] : data
  if (!group || typeof group !== 'object' || typeof (group as OnlineGroup).id !== 'string'
      || typeof (group as OnlineGroup).invite_code !== 'string') {
    throw new Error('Der Server hat keine gültige Gruppe zurückgegeben.')
  }
  const parsed = group as OnlineGroup
  if (parsed.game_state != null && !validGameSnapshot(parsed.game_state, parsed.game_key)) {
    throw new Error('Der Server hat einen ungültigen Spielstand zurückgegeben.')
  }
  return parsed
}

export async function createOnlineGroup(_user: User, name: string, avatarId: string | null, gameKey = 'blobfahrer') {
  const { data, error } = await requireClient().rpc('blobba_create_group', { p_game_key: gameKey, p_name: name, p_avatar_id: avatarId })
  if (error) throw error
  return parseGroupResult(data)
}

export async function joinOnlineGroup(inviteCode: string, _user: User, name: string, avatarId: string | null) {
  const { data, error } = await requireClient().rpc('blobba_join_group', { p_invite_code: inviteCode.trim().toUpperCase(), p_name: name, p_avatar_id: avatarId })
  if (error) throw error
  return parseGroupResult(data)
}

export async function createHybridGroup(gameState: unknown, name: string, avatarId: string | null, slotId: string) {
  const { data, error } = await requireClient().rpc('blobba_create_hybrid', {
    p_game_state: gameState, p_name: name, p_avatar_id: avatarId, p_slot_id: slotId,
  })
  if (error) throw error
  return parseGroupResult(data)
}

export async function fetchOnlineInvitation(inviteCode: string): Promise<OnlineInvitation> {
  const { data, error } = await requireClient().rpc('blobba_available_slots', { p_invite_code: inviteCode.trim().toUpperCase() })
  if (error) throw error
  const result = Array.isArray(data) && data.length === 1 ? data[0] : data
  if (!result || typeof result !== 'object' || !Array.isArray(result.slots) || !['lobby', 'playing', 'finished'].includes(result.status)) {
    throw new Error('Die Einladung konnte nicht geöffnet werden.')
  }
  return result as OnlineInvitation
}

export async function claimOnlineSlot(inviteCode: string, slotId: string) {
  const { data, error } = await requireClient().rpc('blobba_claim_slot', {
    p_invite_code: inviteCode.trim().toUpperCase(), p_slot_id: slotId,
  })
  if (error) throw error
  return parseGroupResult(data)
}

export async function transferOnlineToOffline(groupId: string, slotId: string) {
  const { error } = await requireClient().rpc('blobba_transfer_offline', {
    p_group_id: groupId, p_recipient_slot_id: slotId,
  })
  if (error) throw error
}

export async function takeOfflineGame(groupId: string): Promise<unknown> {
  const { data, error } = await requireClient().rpc('blobba_take_offline', { p_group_id: groupId })
  if (error) throw error
  return Array.isArray(data) && data.length === 1 ? data[0] : data
}

export async function fetchGroupSnapshot(groupId: string) {
  const client = requireClient()
  const [{ data: group, error: groupError }, { data: members, error: membersError }] = await Promise.all([
    client.rpc('blobba_get_group', { p_group_id: groupId }),
    client.from('game_members').select().eq('group_id', groupId).order('joined_at', { ascending: true }),
  ])
  if (groupError) throw groupError
  if (membersError) throw membersError
  return { group: parseGroupResult(group), members: (members ?? []) as OnlineMember[] }
}

export function subscribeToGroup(groupId: string, callback: () => void) {
  if (!supabase) return () => {}
  const client = supabase
  const channel: RealtimeChannel = client.channel(`game-group-${groupId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'game_groups', filter: `id=eq.${groupId}` }, callback)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'game_members', filter: `group_id=eq.${groupId}` }, callback)
    .subscribe((status) => { if (status === 'SUBSCRIBED') callback() })
  // Reconcile missed Realtime updates and reconnects, including backgrounded mobile browsers.
  const interval = window.setInterval(callback, 6000)
  return () => { window.clearInterval(interval); void client.removeChannel(channel) }
}

export async function removeOnlineMember(groupId: string, userId: string) {
  const { error } = await requireClient().from('game_members').delete().eq('group_id', groupId).eq('user_id', userId)
  if (error) throw error
}

export async function leaveOnlineGroup(groupId: string, _userId: string) {
  const { error } = await requireClient().rpc('blobba_leave_group', { p_group_id: groupId })
  if (error) throw error
}

export async function updateOnlineGameState(groupId: string, gameState: unknown, status: OnlineGroup['status'] = 'playing') {
  if (gameState && typeof gameState === 'object' && 'players' in gameState) {
    // New private-mission RPC is optional until the owner authorizes its
    // migration. Never put the candidates into a legacy shared state write.
    const state = gameState as { phase?: unknown; currentCardId?: unknown; usedDetectiveTaskIds?: unknown }
    if (state.phase === 'card' && state.currentCardId === 'green-detective'
        && Array.isArray(state.usedDetectiveTaskIds) && state.usedDetectiveTaskIds.length > 0) {
      const candidates = greenDetectiveTasks.map((task) => ({ id: task.id, text: document.documentElement.lang === 'en' ? task.en : task.de }))
      const { error } = await requireClient().rpc('blobba_update_private_mission', {
        p_group_id: groupId, p_game_state: gameState, p_status: status, p_candidates: candidates,
      })
      if (!error) return
      // An older schema has no such RPC. Its ordinary draw remains playable
      // without sending a mission catalog to the shared state.
      if (error.code !== 'PGRST202' && error.code !== '42883') throw error
    }
    const { error } = await requireClient().rpc('blobba_update_blobben', { p_group_id: groupId, p_game_state: gameState, p_status: status })
    if (error) throw error
    return
  }
  const { error } = await requireClient().from('game_groups').update({
    status,
    game_state: gameState,
    updated_at: new Date().toISOString(),
  }).eq('id', groupId).select('id').single()
  if (error) throw error
}

export function inviteUrl(inviteCode: string, gameKey = 'busfahrer') {
  return `${window.location.origin}${window.location.pathname}#${gameKey}-online?invite=${encodeURIComponent(inviteCode)}`
}
