import test from 'node:test'
import assert from 'node:assert/strict'
import { nonEmptyDeck, eligiblePartnerIndexes, unusedOrAll } from '../src/games/klatschen/gameplayGuards.ts'

test('zero-card play cannot be created when custom cards are unavailable', () => {
  assert.deepEqual(nonEmptyDeck([]), ['self-1'])
  assert.deepEqual(nonEmptyDeck(['green-reverse']), ['green-reverse'])
})

test('Blobb-Partner only offers eligible distinct nonpartners, including exhausted groups', () => {
  const roster = [{id:'a',partnerIds:['b']},{id:'b',partnerIds:['a']},{id:'c',partnerIds:[]}]
  assert.deepEqual(eligiblePartnerIndexes(roster,0),[2])
  assert.deepEqual(eligiblePartnerIndexes(roster.slice(0,2),0),[])
  assert.deepEqual(eligiblePartnerIndexes(roster.slice(0,1),0),[])
  assert.deepEqual(eligiblePartnerIndexes(roster,2),[0,1])
})

test('finite vote pool is reused only after all distinct cards were drawn', () => {
  const pool = [{id:'1'},{id:'2'}]
  assert.deepEqual(unusedOrAll(pool,['1']),[pool[1]])
  assert.deepEqual(unusedOrAll(pool,['1','2']),pool)
})
