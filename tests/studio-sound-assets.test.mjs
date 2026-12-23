import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'

const directory = new URL('../src/assets/audio/', import.meta.url)
const studio = new URL('studio/', directory)
test('Studio supplies a distinct encoded sample for every audio cue', () => {
  const manager = readFileSync(new URL('../src/audio/audioManager.ts', import.meta.url), 'utf8')
  const declaration = manager.match(/export type SoundName =([\s\S]+?)export type ActionSoundCategory/)?.[1]
  assert(declaration)
  const cueNames = [...declaration.matchAll(/'([^']+)'/g)].map(match => match[1]).sort()
  const files = readdirSync(studio).filter(name => name.endsWith('.mp3')).sort()
  assert.deepEqual(files, cueNames.map(name => name + '.mp3'))
  const hashes = files.map(name => {
    const data = readFileSync(new URL(name, studio))
    assert.ok(data.length > 3000 && data.length < 50000, name)
    assert.ok(data.subarray(0, 3).toString() === 'ID3' || (data[0] === 255 && (data[1] & 224) === 224), name)
    return createHash('sha256').update(data).digest('hex')
  })
  assert.equal(new Set(hashes).size, cueNames.length)
})

test('Niklas’s approved card-circle deal recording stays unchanged', () => {
  const data = readFileSync(new URL('blobben-card-deal.mp3', studio))
  const gitBlob = createHash('sha1').update(`blob ${data.length}\0`).update(data).digest('hex')
  assert.equal(gitBlob, '4f59e55540d5463ab9fd2a50408cf5e8c5ba3f78')
})
