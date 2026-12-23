// Studio effects are original rendered samples. The previous sound design
// remains recoverable from the release documented in assets/audio/studio/README.md.
import { cueVariation, inferControlSound, resolveSoundAsset } from './soundPolicy.ts'

const soundFiles = import.meta.glob<string>('../assets/audio/studio/*.mp3', {
  eager: true, import: 'default', query: '?url',
})

export type SoundName =
  | 'ui-click' | 'ui-back' | 'ui-confirm' | 'ui-delete'
  | 'game-start' | 'card-draw' | 'blobben-card-draw' | 'pyramid-card-reveal' | 'card-flip' | 'correct' | 'wrong'
  | 'success' | 'player-change' | 'notification' | 'favorite-on'
  | 'favorite-off' | 'collect-card' | 'remove-card' | 'game-finish' | 'blobben-card-deal'
  | 'nav-open' | 'panel-open' | 'panel-close' | 'settings-open' | 'roster-open'
  | 'ui-select' | 'toggle-on' | 'toggle-off' | 'player-add' | 'player-remove'
  | 'avatar-select' | 'card-info-open' | 'step-up' | 'step-down' | 'answer-correct' | 'answer-wrong'

export type ActionSoundCategory = 'back' | 'continue' | 'select' | 'add-player' | 'remove-player' | 'start-game'

const ENABLED_KEY = 'blobbaSoundEffectsEnabled'
const VOLUME_KEY = 'blobbaSoundEffectsVolume'
let context: AudioContext | null = null
let master: GainNode | null = null
let unlockPromise: Promise<boolean> | null = null
let clickDispatchActive = false
let soundPlayedForClick = false
let lastActionSoundAt = 0
const buffers = new Map<string, AudioBuffer>()
const loading = new Map<string, Promise<AudioBuffer | null>>()
const pendingCues = new Map<SoundName, symbol>()
const activeSources = new Map<SoundName, AudioBufferSourceNode>()
const cuePlayCounts = new Map<SoundName, number>()
const mediaFallback = new Map<SoundName, HTMLAudioElement>()
let enabled = readStored(ENABLED_KEY, 'false') === 'true'
const isAppleMobile = /iPad|iPhone|iPod/i.test(navigator.userAgent) || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
let volume = clampVolume(Number(readStored(VOLUME_KEY, '0.65')))

function readStored(key: string, fallback: string) {
  try { return localStorage.getItem(key) ?? fallback } catch { return fallback }
}

function persist(key: string, value: string) {
  try { localStorage.setItem(key, value) } catch { /* Audio remains usable without storage. */ }
}

function clampVolume(value: number) {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0.65
}

function soundUrl(name: string) {
  return soundFiles[`../assets/audio/studio/${resolveSoundAsset(name)}.mp3`]
}

let sessionReleaseTimer: number | undefined
function configureEffectsSession() {
  // User's preference: iOS Silent mode must be respected. Ambient Web Audio
  // does not request the playback category or register a Now Playing session.
  // Never use a media element on an iPhone/iPad.
  try {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
    if (session && session.type !== 'ambient') session.type = 'ambient'
  } catch { /* Older browsers use their default Web Audio category. */ }
}

function cancelSessionRelease() {
  window.clearTimeout(sessionReleaseTimer)
  sessionReleaseTimer = undefined
}

function releaseEffectsSession() {
  cancelSessionRelease()
  configureEffectsSession()
}

function releaseEffectsSessionWhenIdle() {
  cancelSessionRelease()
  if (activeSources.size || pendingCues.size || unlockPromise) return
  sessionReleaseTimer = window.setTimeout(() => {
    if (!activeSources.size && !pendingCues.size && !unlockPromise) releaseEffectsSession()
  }, 80)
}

function createContext() {
  const AudioConstructor = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioConstructor) return null
  if (!context) {
    context = new AudioConstructor()
    master = context.createGain()
    master.gain.value = volume
    master.connect(context.destination)
  }
  return context
}

function cacheSample(ctx: AudioContext, cue: string): Promise<AudioBuffer | null> {
  const name = resolveSoundAsset(cue)
  const cached = buffers.get(name)
  if (cached) return Promise.resolve(cached)
  const pending = loading.get(name)
  if (pending) return pending
  const url = soundUrl(name)
  if (!url) return Promise.resolve(null)
  const request = (async () => {
    try {
      const response = await fetch(url)
      if (!response.ok) return null
      const sample = await ctx.decodeAudioData(await response.arrayBuffer())
      buffers.set(name, sample)
      return sample
    } catch { return null }
    finally { loading.delete(name) }
  })()
  loading.set(name, request)
  return request
}

function preloadSamples(ctx: AudioContext) {
  for (const file of Object.keys(soundFiles)) {
    const name = file.split('/').pop()?.replace(/\.mp3$/, '')
    if (name) void cacheSample(ctx, name)
  }
}

export function getSoundSettings() {
  return { enabled, volume }
}

export function setSoundEffectsEnabled(value: boolean) {
  enabled = value
  persist(ENABLED_KEY, String(value))
  if (value) void unlockAudio()
  else {
    stopAllSounds()
    releaseEffectsSession()
    if (context?.state === 'running') void context.suspend().catch(() => {})
  }
}

export function setSoundEffectsVolume(value: number) {
  volume = clampVolume(value)
  persist(VOLUME_KEY, String(volume))
  if (master && context) master.gain.setTargetAtTime(volume, context.currentTime, .02)
  for (const audio of mediaFallback.values()) audio.volume = volume
  if (volume === 0) { stopAllSounds(); releaseEffectsSession() }
}

export function unlockAudio(): Promise<boolean> {
  if (!enabled || document.hidden || volume === 0) return Promise.resolve(false)
  cancelSessionRelease()
  configureEffectsSession()
  if (context?.state === 'running') {
    releaseEffectsSessionWhenIdle()
    return Promise.resolve(true)
  }
  // An early touch pointerdown can lack media activation on iOS; do not
  // let its unsettled resume promise block the subsequent real tap.
  if (unlockPromise && !navigator.userActivation?.isActive) return unlockPromise
  try {
    const ctx = createContext()
    if (!ctx) { releaseEffectsSessionWhenIdle(); return Promise.resolve(false) }
    const silent = ctx.createBufferSource()
    silent.buffer = ctx.createBuffer(1, 1, ctx.sampleRate)
    silent.connect(ctx.destination)
    silent.addEventListener('ended', () => silent.disconnect(), { once: true })
    silent.start()
    preloadSamples(ctx)
    const pending = Promise.race([
      ctx.resume().then(() => ctx.state === 'running').catch(() => false),
      new Promise<boolean>(resolve => window.setTimeout(() => resolve(ctx.state === 'running'), 1000)),
    ])
    unlockPromise = pending
    void pending.finally(() => {
      if (unlockPromise !== pending) return
      unlockPromise = null
      if (!enabled || document.hidden) {
        releaseEffectsSession()
        if (ctx.state === 'running') void ctx.suspend().catch(() => {})
      } else releaseEffectsSessionWhenIdle()
    })
    return pending
  } catch { releaseEffectsSessionWhenIdle(); return Promise.resolve(false) }
}

export function stopSound(name: SoundName) {
  pendingCues.delete(name)
  const source = activeSources.get(name)
  if (source) {
    activeSources.delete(name)
    try { source.stop() } catch { /* Already ended. */ }
  }
  const audio = mediaFallback.get(name)
  if (audio) {
    audio.pause()
    try { audio.currentTime = 0 } catch { /* Metadata not ready yet. */ }
  }
  releaseEffectsSessionWhenIdle()
}

function stopAllSounds() {
  for (const name of [...pendingCues.keys(), ...activeSources.keys(), ...mediaFallback.keys()]) stopSound(name)
}

function playMediaFallback(name: SoundName) {
  // HTMLAudioElement can register as Now Playing in iOS even for a short
  // cue. Never use it on an iPhone or iPad. Older TVs may still need it.
  if (isAppleMobile || document.hidden || !enabled || volume === 0) return
  const url = soundUrl(name)
  if (!url) return
  try {
    let audio = mediaFallback.get(name)
    if (!audio) {
      audio = new Audio(url)
      audio.preload = 'auto'
      audio.setAttribute('playsinline', '')
      mediaFallback.set(name, audio)
    }
    audio.volume = volume
    void audio.play().catch(() => { /* An autoplay restriction must not block gameplay. */ })
  } catch { /* Sound is optional. */ }
}

function playBuffer(name: SoundName, sample: AudioBuffer) {
  if (!context || context.state !== 'running' || !master || !enabled || volume === 0 || document.hidden) return
  cancelSessionRelease()
  configureEffectsSession()
  const source = context.createBufferSource()
  source.buffer = sample
  const count = cuePlayCounts.get(name) ?? 0
  cuePlayCounts.set(name, count + 1)
  const variation = cueVariation(name, count)
  source.playbackRate.value = variation.rate
  const cueGain = context.createGain()
  cueGain.gain.value = variation.gain
  source.connect(cueGain).connect(master)
  activeSources.set(name, source)
  source.addEventListener('ended', () => {
    if (activeSources.get(name) === source) activeSources.delete(name)
    source.disconnect()
    cueGain.disconnect()
    releaseEffectsSessionWhenIdle()
  }, { once: true })
  const resultOffset = name === 'answer-correct' || name === 'answer-wrong' ? .13 : 0
  source.start(context.currentTime + resultOffset + (isAppleMobile ? .025 : 0))
}

export function playSound(name: SoundName) {
  if (!enabled || volume === 0 || document.hidden) return
  if (clickDispatchActive) soundPlayedForClick = true
  // Use the short authentic card turn followed by the restored result cue.
  if (name === 'answer-correct' || name === 'answer-wrong') playSound('pyramid-card-reveal')
  stopSound(name)
  cancelSessionRelease()
  configureEffectsSession()
  const sample = buffers.get(resolveSoundAsset(name))
  if (context?.state === 'running' && sample) {
    playBuffer(name, sample)
    return
  }
  // Unlock from the originating gesture and queue only fresh cues. The
  // first tap may need to wait very briefly for a sample to decode.
  const ticket = Symbol(name)
  pendingCues.set(name, ticket)
  const startedAt = performance.now()
  const ready = unlockAudio()
  const ctx = context
  if (!ctx) {
    pendingCues.delete(name)
    playMediaFallback(name)
    releaseEffectsSessionWhenIdle()
    return
  }
  void Promise.all([ready, cacheSample(ctx, name)]).then(([running, decoded]) => {
    if (pendingCues.get(name) !== ticket) return
    pendingCues.delete(name)
    if (!enabled || volume === 0 || document.hidden || performance.now() - startedAt > 1200) { releaseEffectsSessionWhenIdle(); return }
    if (running && decoded) playBuffer(name, decoded)
    else { playMediaFallback(name); releaseEffectsSessionWhenIdle() }
  }).catch(() => { pendingCues.delete(name); releaseEffectsSessionWhenIdle() })
}

// Touch activation is delivered at pointerup/touchend, not necessarily
// pointerdown; retry on the actual click as well as a TV remote key.
const warmAudio = () => { if (enabled && context?.state !== 'running') void unlockAudio() }
document.addEventListener('pointerdown', event => { if (event.pointerType !== 'touch') warmAudio() }, { capture: true, passive: true })
document.addEventListener('pointerup', event => { if (event.pointerType === 'touch') warmAudio() }, { capture: true, passive: true })
document.addEventListener('touchend', warmAudio, { capture: true, passive: true })
document.addEventListener('click', warmAudio, { capture: true })
document.addEventListener('keydown', warmAudio, { capture: true })
function suspendEffects() {
  stopAllSounds()
  releaseEffectsSession()
  if (context?.state === 'running') void context.suspend().catch(() => {})
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) suspendEffects()
})
window.addEventListener('pagehide', suspendEffects)

const actionSoundMap: Record<ActionSoundCategory, SoundName> = {
  back: 'ui-back',
  continue: 'ui-select',
  select: 'ui-select',
  'add-player': 'player-add',
  'remove-player': 'player-remove',
  'start-game': 'game-start',
}

export function playActionSound(category: ActionSoundCategory) {
  if (clickDispatchActive) soundPlayedForClick = true
  const now = performance.now()
  if (now - lastActionSoundAt < 55) return
  lastActionSoundAt = now
  playSound(actionSoundMap[category])
}

document.addEventListener('click', () => {
  clickDispatchActive = true
  soundPlayedForClick = false
  window.setTimeout(() => { clickDispatchActive = false; soundPlayedForClick = false }, 0)
}, { capture: true })

document.addEventListener('click', (event) => {
  const control = (event.target as HTMLElement | null)?.closest<HTMLButtonElement | HTMLAnchorElement>('button, a.game-button')
  if (control && !soundPlayedForClick && !(control instanceof HTMLButtonElement && control.disabled)) {
    const cue = inferControlSound(control.dataset, [control.textContent, control.getAttribute('aria-label')].filter(Boolean).join(' '))
    if (cue) playSound(cue)
  }
  clickDispatchActive = false
  soundPlayedForClick = false
})


document.addEventListener('change', event => {
  const input = event.target
  if (!(input instanceof HTMLInputElement) || input.type !== 'checkbox' || input.disabled || input.hasAttribute('data-sound-enabled')) return
  playSound(input.checked ? 'toggle-on' : 'toggle-off')
})
