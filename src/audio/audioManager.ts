// Studio effects are original rendered samples. The previous sound design
// remains recoverable from the release documented in assets/audio/studio/README.md.
const soundFiles = import.meta.glob<string>('../assets/audio/studio/*.mp3', {
  eager: true, import: 'default', query: '?url',
})

export type SoundName =
  | 'ui-click' | 'ui-back' | 'ui-confirm' | 'ui-delete'
  | 'game-start' | 'card-draw' | 'blobben-card-draw' | 'pyramid-card-reveal' | 'card-flip' | 'correct' | 'wrong'
  | 'success' | 'player-change' | 'notification' | 'favorite-on'
  | 'favorite-off' | 'collect-card' | 'remove-card' | 'game-finish' | 'blobben-card-deal'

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
  return soundFiles[`../assets/audio/studio/${name}.mp3`]
}

function configureEffectsSession() {
  // AudioSession is not yet available on every browser. Ambient sound is
  // explicitly a UI/game effect, not music or a lock-screen media player.
  try {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
    if (session) session.type = 'ambient'
  } catch { /* Older browsers use their default Web Audio category. */ }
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

function cacheSample(ctx: AudioContext, name: string): Promise<AudioBuffer | null> {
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
    if (context?.state === 'running') void context.suspend().catch(() => {})
  }
}

export function setSoundEffectsVolume(value: number) {
  volume = clampVolume(value)
  persist(VOLUME_KEY, String(volume))
  if (master && context) master.gain.setTargetAtTime(volume, context.currentTime, .02)
  for (const audio of mediaFallback.values()) audio.volume = volume
}

export function unlockAudio(): Promise<boolean> {
  if (!enabled || document.hidden) return Promise.resolve(false)
  configureEffectsSession()
  if (context?.state === 'running') return Promise.resolve(true)
  if (unlockPromise) return unlockPromise
  try {
    const ctx = createContext()
    if (!ctx) return Promise.resolve(false)
    // Do this synchronously in the actual user gesture (including iOS PWAs).
    const silent = ctx.createBufferSource()
    silent.buffer = ctx.createBuffer(1, 1, ctx.sampleRate)
    silent.connect(ctx.destination)
    silent.start()
    preloadSamples(ctx)
    const pending = ctx.resume().then(() => ctx.state === 'running').catch(() => false)
    unlockPromise = pending
    void pending.finally(() => { if (unlockPromise === pending) unlockPromise = null })
    return pending
  } catch { return Promise.resolve(false) }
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
  const source = context.createBufferSource()
  source.buffer = sample
  source.connect(master)
  activeSources.set(name, source)
  source.addEventListener('ended', () => {
    if (activeSources.get(name) === source) activeSources.delete(name)
    source.disconnect()
  }, { once: true })
  source.start()
}

export function playSound(name: SoundName) {
  if (!enabled || volume === 0 || document.hidden) return
  if (clickDispatchActive) soundPlayedForClick = true
  stopSound(name)
  const sample = buffers.get(name)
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
    return
  }
  void Promise.all([ready, cacheSample(ctx, name)]).then(([running, decoded]) => {
    if (pendingCues.get(name) !== ticket) return
    pendingCues.delete(name)
    if (!enabled || volume === 0 || document.hidden || performance.now() - startedAt > 250) return
    if (running && decoded) playBuffer(name, decoded)
    else playMediaFallback(name)
  }).catch(() => {})
}

// A real pointer/key gesture warms the audio buffers before the click
// action. Do not initialize a media session on startup when sounds are off.
document.addEventListener('pointerdown', () => { if (enabled && context?.state !== 'running') void unlockAudio() }, { capture: true, passive: true })
document.addEventListener('keydown', () => { if (enabled && context?.state !== 'running') void unlockAudio() }, { capture: true })
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return
  stopAllSounds()
  if (context?.state === 'running') void context.suspend().catch(() => {})
})
window.addEventListener('pagehide', () => {
  stopAllSounds()
  if (context?.state === 'running') void context.suspend().catch(() => {})
})

const actionSoundMap: Record<ActionSoundCategory, SoundName> = {
  back: 'ui-back',
  continue: 'ui-confirm',
  select: 'ui-click',
  'add-player': 'ui-confirm',
  'remove-player': 'ui-delete',
  'start-game': 'game-start',
}

export function playActionSound(category: ActionSoundCategory) {
  if (clickDispatchActive) soundPlayedForClick = true
  const now = performance.now()
  if (now - lastActionSoundAt < 55) return
  lastActionSoundAt = now
  playSound(actionSoundMap[category])
}

function inferButtonSound(button: HTMLButtonElement | HTMLAnchorElement): ActionSoundCategory {
  const data = button instanceof HTMLButtonElement ? button.dataset : button.dataset
  const action = [data.action, data.klatschenAction, ...Object.keys(data), button.textContent, button.getAttribute('aria-label')]
    .filter(Boolean).join(' ').toLocaleLowerCase('de')
  if (/spieler.*hinzuf|add.player/.test(action)) return 'add-player'
  if (/spieler.*entfern|remove.player|löschen/.test(action)) return 'remove-player'
  if (/abbrechen|schließen|zurück|beenden|neustart|neu starten|erneut spielen|logout|\bnein\b|cancel|close|back|exit|restart|keep-pyramid/.test(action)) return 'back'
  if (/spiel starten|start-game/.test(action)) return 'start-game'
  if (/\bja\b|weiter|bestät|fertig|speichern|erstellen|beitreten|starten|nächste|karte ziehen|karte aufdecken|kopieren|einladen|login|registrieren/.test(action)) return 'continue'
  return 'select'
}

document.addEventListener('click', () => {
  clickDispatchActive = true
  soundPlayedForClick = false
  window.setTimeout(() => { clickDispatchActive = false; soundPlayedForClick = false }, 0)
}, { capture: true })

document.addEventListener('click', (event) => {
  const control = (event.target as HTMLElement | null)?.closest<HTMLButtonElement | HTMLAnchorElement>('button, a.game-button')
  if (control && !soundPlayedForClick && !(control instanceof HTMLButtonElement && control.disabled)) {
    playActionSound(inferButtonSound(control))
  }
  clickDispatchActive = false
  soundPlayedForClick = false
})

