import test from 'node:test'
import assert from 'node:assert/strict'
import { minimumBusDeckCount, sharedBusRoundLength } from '../src/busDeck.ts'
test('Busfahrer allocates enough actual 32-card packs for every supported player count and difficulty', () => {
  for (let players = 1; players <= 20; players++) {
    for (const busCards of [4,5,6]) {
      const packs = minimumBusDeckCount(players, 32, busCards)
      assert.ok(packs*32 >= players*4 + 10 + busCards)
      assert.ok(packs >= (players >= 6 ? 2 : 1))
    }
  }
  assert.equal(minimumBusDeckCount(4,32,5), 1)
  assert.equal(minimumBusDeckCount(5,32,5), 2)
  assert.equal(minimumBusDeckCount(20,32,6), 3)
})

test('online bus difficulty is shared and older state defaults consistently', () => {
  assert.deepEqual([4,5,6].map(value=>sharedBusRoundLength(value)),[4,5,6])
  assert.equal(sharedBusRoundLength(undefined),5)
  assert.equal(sharedBusRoundLength(undefined,6),6)
  assert.equal(sharedBusRoundLength('4'),5)
})
