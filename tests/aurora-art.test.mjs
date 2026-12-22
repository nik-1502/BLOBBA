import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'

const directory = new URL('../src/assets/aurora/icons/', import.meta.url)
const motifs = [
  'clap', 'gift', 'point', 'group', 'star', 'left', 'right', 'bubble', 'mic',
  'scroll', 'people', 'shirt', 'clock', 'vote', 'fist', 'eyes', 'book',
  'wave', 'toast', 'thumb', 'nose', 'double', 'partner', 'question',
  'reverse', 'envelope', 'silent', 'bolt',
]

test('Aurora has one generated WebP for every card and effect motif', () => {
  assert.deepEqual(readdirSync(directory).sort(), motifs.map((name) => name + '.webp').sort())
  for (const name of motifs) {
    const bytes = readFileSync(new URL(name + '.webp', directory))
    assert.equal(bytes.subarray(0, 4).toString(), 'RIFF')
    assert.equal(bytes.subarray(8, 12).toString(), 'WEBP')
    assert.ok(bytes.length > 2000, name + ' must contain image data')
  }
})
