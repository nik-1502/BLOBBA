import test from 'node:test'
import assert from 'node:assert/strict'
import { chooseRandomAvatar, lobbyAvatarChoices } from '../src/avatar-selection.ts'

const avatars = ['a', 'b', 'c', 'd'].map(id => ({ id }))

test('offline avatars are random among unused images', () => {
  const roster = []
  for (let n = 0; n < avatars.length; n++) {
    roster.push(chooseRandomAvatar(avatars, roster.map(item => item.id), () => .42))
  }
  assert.equal(new Set(roster.map(item => item.id)).size, avatars.length)
  assert.equal(chooseRandomAvatar(avatars, [], () => 0).id, 'a')
  assert.equal(chooseRandomAvatar(avatars, [], () => .999).id, 'd')
  assert.equal(chooseRandomAvatar(avatars, roster.map(item => item.id), () => 0).id, 'a')
  assert.equal(chooseRandomAvatar([], []), undefined)
})

test('online avatar choices keep the matching theme and expand when exhausted', () => {
  const preferred = avatars.slice(0, 2)
  assert.deepEqual(lobbyAvatarChoices(preferred, avatars, new Set(['a'])), preferred)
  assert.deepEqual(lobbyAvatarChoices(preferred, avatars, new Set(['a', 'b'])), avatars)
})
