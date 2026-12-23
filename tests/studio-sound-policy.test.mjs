import test from 'node:test'
import assert from 'node:assert/strict'
import { inferControlSound, cueVariation, resolveSoundAsset } from '../src/audio/soundPolicy.ts'

test('sound direction maps distinct controls to semantic cue families', () => {
  const cases = [
    [{ klatschenAction:'players' }, 'roster-open'],
    [{ klatschenAction:'settings' }, 'settings-open'],
    [{ menuView:'players' }, 'roster-open'],
    [{ menuView:'menu' }, 'panel-close'],
    [{ klatschenAction:'close-players' }, 'panel-close'],
    [{ klatschenAction:'detective-open' }, 'card-info-open'],
    [{ klatschenHeld:'partner-status' }, 'card-info-open'],
    [{ menuAdd:'' }, 'player-add'],
    [{ removePlayer:'1' }, 'player-remove'],
    [{ avatarId:'classic' }, 'avatar-select'],
    [{ cardCountDelta:'1' }, 'step-up'],
    [{ cardCountDelta:'-1' }, 'step-down'],
    [{ cardPreset:'classic' }, 'ui-select'],
    [{ menuSavePlayers:'' }, 'ui-confirm'],
    [{ klatschenAction:'draw' }, null],
    [{ klatschenAction:'next' }, null],
    [{ choice:'red' }, null],
    [{ startGame:'' }, null],
  ]
  for (const [attrs, sound] of cases) assert.equal(inferControlSound(attrs, 'English or German'), sound, JSON.stringify(attrs))
})
test('repeat variation is subtle and precise game cues keep their timing', () => {
  assert.notDeepEqual(cueVariation('ui-click',0), cueVariation('ui-click',1))
  assert.notDeepEqual(cueVariation('player-change',0), cueVariation('player-change',1))
  for (const name of ['blobben-card-deal','blobben-card-draw','correct','answer-correct','wrong','settings-open']) {
    for(let i=0;i<5;i++) assert.deepEqual(cueVariation(name,i),{rate:1,gain:1})
  }
})

test('new semantic controls reuse the preferred earlier recordings without shrill new assets', () => {
  assert.equal(resolveSoundAsset('settings-open'), 'notification')
  assert.equal(resolveSoundAsset('roster-open'), 'player-change')
  assert.equal(resolveSoundAsset('toggle-on'), 'favorite-on')
  assert.equal(resolveSoundAsset('blobben-card-deal'), 'blobben-card-deal')
})
