import type { SoundName } from './audioManager.ts'

// Semantic fallback for controls without a dedicated gameplay cue. Prefer
// stable data attributes over translated words; outcomes are sounded by the
// game logic itself, never guessed from a button label.
export function inferControlSound(data: Record<string, string | undefined>, label = ''): SoundName | null {
  const has = (key: string) => Object.prototype.hasOwnProperty.call(data, key)
  const gameAction = data.klatschenAction ?? data.action
  if (['draw', 'next', 'wait', 'reveal-pyramid', 'finish-player-pyramid', 'show-final-summary', 'start-player-round', 'start-bus'].includes(gameAction ?? '') ||
      has('choice') || has('busChoice') || has('klatschenTarget') || has('pyramidTarget')) return null
  if (gameAction === 'settings' || has('setupRules')) return 'settings-open'
  if (gameAction === 'players' || data.menuView === 'players') return 'roster-open'
  if (gameAction === 'close-players' || gameAction === 'cancel-held' || data.menuView === 'menu' ||
      has('modalClose') || has('menuClose') || has('closeSetupUtility') || has('closePlayerAvatar')) return 'panel-close'
  if (gameAction === 'detective-open') return 'card-info-open'
  if (gameAction === 'detective-done') return 'panel-close'
  if (has('klatschenHeld')) return 'card-info-open'
  if (has('setupInfo') || has('editPlayerAvatar') || has('onlineAvatarEdit') ||
      has('openCardSave') || has('customizeCardRules') || has('editCustomPreset') || has('onlineJoin') ||
      has('onlineInvite') || has('onlineCreate') || has('menuView')) return 'panel-open'
  if (has('avatarId') || has('playerAvatarId') || has('onlineAvatarId') || has('selectProfile')) return 'avatar-select'
  if (has('addPlayer') || has('menuAdd')) return 'player-add'
  if (has('removePlayer') || has('menuRemove')) return 'player-remove'
  if (has('cardCountDelta')) return Number(data.cardCountDelta) > 0 ? 'step-up' : 'step-down'
  if (has('setupMode') || has('busDifficulty') || has('cardPreset') || has('selectCustomPreset') || has('homeCategory')) return 'ui-select'
  if (has('startGame')) return null // Actual round start emits its own cue.
  if (has('resumeGame')) return 'nav-open'
  if (has('menuApply') || has('menuSavePlayers') || has('saveSetupRules') || has('confirmCardDelete')) return 'ui-confirm'
  if (has('blobbenCancel') || has('leaveCancel') || has('cancelCardDelete') || has('cancelCardSave')) return 'panel-close'
  const text = label.toLowerCase()
  if (/abbrechen|schließen|zurück|beenden|cancel|close|back|exit|restart|neu starten|neustart/.test(text)) return 'ui-back'
  if (/speichern|bestätig|übernehmen|fertig|save|confirm|apply|done|copy|kopieren/.test(text)) return 'ui-confirm'
  if (/weiter|nächste|continue|next/.test(text)) return 'ui-select'
  return 'ui-click'
}

// Only mundane, frequent feedback is given natural micro-variation;
// exact animation cues and semantic success/error motifs remain stable.
const subtleVariation = new Set<SoundName>(['ui-click','ui-select','step-up','step-down','player-change'])
const variations = [{ rate: 1, gain: 1 }, { rate: 1.025, gain: .94 }, { rate: .98, gain: .98 }, { rate: 1.012, gain: .91 }]
export function cueVariation(name: SoundName, index: number) {
  return subtleVariation.has(name) ? variations[index % variations.length]! : variations[0]!
}

// Reuse the exact Studio II sound recordings Niklas preferred. Semantic
// events still differ where it matters; no newer, shrill samples are loaded.
export const soundAliases = {
  'nav-open': 'ui-confirm',
  'panel-open': 'ui-confirm',
  'panel-close': 'ui-back',
  'settings-open': 'notification',
  'roster-open': 'player-change',
  'ui-select': 'ui-click',
  'toggle-on': 'favorite-on',
  'toggle-off': 'favorite-off',
  'player-add': 'ui-confirm',
  'player-remove': 'ui-delete',
  'avatar-select': 'favorite-on',
  'card-info-open': 'notification',
  'step-up': 'ui-click',
  'step-down': 'ui-click',
  'answer-correct': 'correct',
  'answer-wrong': 'wrong',
} as const satisfies Partial<Record<SoundName, SoundName>>

export function resolveSoundAsset(name: string): string {
  const aliases: Partial<Record<string, string>> = soundAliases
  return aliases[name] ?? name
}
