import test from 'node:test'
import assert from 'node:assert/strict'
import { readLocalProfileStore, saveLocalProfileStore, PROFILE_STORAGE_KEY } from '../src/localProfileStore.ts'

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial))
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
}
const valid = new Set(['bier', 'octi-pirate', 'octi-cowboy'])
const read = storage => readLocalProfileStore(storage, valid, 'bier', () => 'initial-id')

test('saved personal name and Octi skin survive closing and reopening the app', () => {
  const storage = memoryStorage()
  const profile = read(storage)
  profile.profiles[0].name = 'Niklas'
  profile.profiles[0].avatarId = 'octi-pirate'
  saveLocalProfileStore(storage, profile)
  const reopened = read(storage)
  assert.equal(reopened.profiles[0].name, 'Niklas')
  assert.equal(reopened.profiles[0].avatarId, 'octi-pirate')
  assert.equal(reopened.activeProfileId, 'initial-id')
  // An online lobby selection is an independent identity, not a profile save.
  const onlineIdentity = { name: reopened.profiles[0].name, avatarId: 'octi-cowboy' }
  assert.notEqual(onlineIdentity.avatarId, reopened.profiles[0].avatarId)
  assert.equal(read(storage).profiles[0].avatarId, 'octi-pirate')
})

test('old saved profiles and multiple players retain names and avatar choices', () => {
  const old = { profiles: [{ id: 'a', name: 'Niklas', avatarId: 'octi-pirate' }, { id: 'b', name: 'Friend', avatarId: 'octi-cowboy' }], activeProfileId: 'b', lastUsedProfileIds: ['a', 'b'] }
  const storage = memoryStorage({ 'getdrunk.profiles.v1': JSON.stringify(old) })
  assert.deepEqual(read(storage), old)
  assert.equal(storage.getItem(PROFILE_STORAGE_KEY), JSON.stringify(old))
})

test('duplicate or invalid IDs are repaired and storage failure is reported', () => {
  const damaged = { profiles: [{ id:'a', name:'Real', avatarId:'octi-pirate' }, { id:'a', name:'Duplicate', avatarId:'bier' }, { id:'', name:'Bad', avatarId:'bier' }], activeProfileId:'a', lastUsedProfileIds:['a','a','missing'] }
  const storage = memoryStorage({ [PROFILE_STORAGE_KEY]: JSON.stringify(damaged) })
  const recovered = read(storage)
  assert.equal(recovered.profiles.length, 1)
  assert.equal(recovered.profiles[0].name, 'Real')
  assert.deepEqual(recovered.lastUsedProfileIds,['a'])
  const blocked = { getItem: () => { throw Error('Storage unavailable') }, setItem: () => { throw Error('Quota exceeded') } }
  assert.equal(read(blocked).profiles[0].id, 'initial-id')
  assert.equal(saveLocalProfileStore(blocked, recovered), false)
  assert.equal(saveLocalProfileStore(storage, recovered), true)
})
