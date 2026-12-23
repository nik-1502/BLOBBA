import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { loadInitialTheme, saveWebAppTheme, WEB_APP_THEME_KEY } from '../src/themePreference.ts'

const stored = new Map()
const mockStorage = {
  getItem: (key) => stored.get(key) ?? null,
  setItem: (key, value) => stored.set(key, value),
}
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: mockStorage,
})

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1]
assert.ok(script)
function earlyTheme(saved, standalone = false, blocked = false) {
  const meta = { content: '' }
  const doc = { documentElement: { dataset: {} }, querySelector: () => meta }
  runInNewContext(script, {
    document: doc,
    navigator: {},
    window: { matchMedia: () => ({ matches: standalone }) },
    localStorage: { getItem: () => { if (blocked) throw Error('Storage unavailable'); return saved } },
  })
  return { choice: doc.documentElement.dataset.themeChoice, color: meta.content }
}

test('fresh browser and installed web app open Aurora without storing a fake selection', () => {
  stored.clear()
  assert.equal(loadInitialTheme(), 'aurora')
  assert.equal(stored.has(WEB_APP_THEME_KEY), false)
  assert.deepEqual(earlyTheme(null, false), { choice: 'aurora', color: '#101d2d' })
  assert.deepEqual(earlyTheme(null, true), { choice: 'aurora', color: '#101d2d' })
})

test('all supported themes are remembered on the next launch', () => {
  stored.clear()
  for (const theme of ['green', 'neon', 'aurora']) {
    saveWebAppTheme(theme)
    assert.equal(stored.get(WEB_APP_THEME_KEY), theme)
    assert.equal(loadInitialTheme(), theme)
    for (const standalone of [true, false]) assert.equal(earlyTheme(theme, standalone).choice, theme)
  }
})

test('existing green is respected; retired themes normalize to dark and unknown values default Aurora', () => {
  for (const [saved, expected] of [['green', 'green'], ['light', 'neon'], ['neon-new', 'neon'], ['unknown', 'aurora']]) {
    stored.set(WEB_APP_THEME_KEY, saved)
    assert.equal(loadInitialTheme(), expected)
    for (const standalone of [false, true]) assert.equal(earlyTheme(saved, standalone).choice, expected)
  }
})

test('unavailable storage falls back to Aurora; changing the theme does not throw', () => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: () => { throw Error('Storage unavailable') },
    setItem: () => { throw Error('Storage unavailable') },
  } })
  try {
    assert.equal(loadInitialTheme(), 'aurora')
    assert.doesNotThrow(() => saveWebAppTheme('green'))
    assert.deepEqual(earlyTheme(null, false, true), { choice: 'aurora', color: '#101d2d' })
  } finally { Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: mockStorage }) }
})

test('installed app splash matches Aurora safe-area color', () => {
  const manifest = JSON.parse(readFileSync(new URL('../public/site.webmanifest', import.meta.url), 'utf8'))
  assert.equal(manifest.theme_color, '#101d2d')
  assert.equal(manifest.background_color, '#101d2d')
  assert.match(html, /name="theme-color" content="#101d2d"/)
})
