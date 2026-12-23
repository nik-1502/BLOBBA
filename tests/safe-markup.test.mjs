import { test } from 'node:test'
import assert from 'node:assert/strict'
import { escapeHtml, safeColor, safeCount, knownAsset, validGameSnapshot } from '../src/safeMarkup.ts'

test('snapshot text, CSS colors and numeric values are safe for markup', () => {
  assert.equal(escapeHtml('<img src=x "&\'>'), '&lt;img src=x &quot;&amp;&#039;&gt;')
  assert.equal(safeColor('#Ab01ff'), '#Ab01ff')
  assert.equal(safeColor('red; background:url(example)'), '#8793a5')
  assert.equal(safeCount('<b>3</b>'), 0)
  assert.equal(safeCount(-2), 0)
  assert.equal(safeCount(5, 3), 3)
})

test('bundled avatar URLs preserve artwork across deployment paths, reject arbitrary assets', () => {
  const assets = [{src:'/assets/cowboy-123.webp'}, {src:'/assets/pirate-456.webp'}]
  assert.equal(knownAsset('/assets/cowboy-123.webp', assets), assets[0].src)
  assert.equal(knownAsset('/preview/assets/cowboy-123.webp', assets), assets[0].src)
  assert.equal(knownAsset('https://example.invalid/unknown.png', assets), '')
  assert.equal(knownAsset('" onerror="x', assets), '')
  assert.equal(knownAsset(null, assets), '')
})

const player = {id:'p', name:'P', avatar:'/assets/cowboy-123.webp', avatarColor:'#aabbcc', drinks:0, heldCards:[], partnerIds:[], detectiveTask:null}
const blobben = {phase:'turn',players:[player],currentPlayerIndex:0,deck:['hidden'],drawIndex:0,remainingSlots:[0],currentCardId:null,drawnSlot:null,selectedTargetIndex:null,openedHeldCardId:null,openedHeldCardOwnerId:null}
const bus = {deck:[],phase:'player-intro',gamePlayers:[{...player,hand:[],questionResults:[]}],currentPlayerIndex:0,busDriverIndex:0,finalResult:'',questionIndex:0,hand:[],questionResults:[],answered:false,feedback:{text:'',kind:'info'},pyramidCards:[],pyramidProgress:0,pyramidHits:[],pyramidDecision:null,busCards:[],busProgress:0,busFailed:false,busLost:false,busFeedbackPending:false,busfahrerUsedCards:[]}
test('valid snapshots including masked deck and original slots remain playable', () => {
  assert.equal(validGameSnapshot(blobben, 'klatschen'), true)
  assert.equal(validGameSnapshot({...blobben,phase:'card',drawIndex:1,remainingSlots:[],drawnSlot:0},'klatschen'),true)
  assert.equal(validGameSnapshot(bus,'blobfahrer'),true)
})
test('invalid remote game structure is rejected before rendering', () => {
  assert.equal(validGameSnapshot({...blobben, currentPlayerIndex:999}, 'klatschen'), false)
  assert.equal(validGameSnapshot({...blobben, players:[{...player,heldCards:5}]}, 'klatschen'), false)
  assert.equal(validGameSnapshot({...blobben,remainingSlots:['bad']}, 'klatschen'), false)
  assert.equal(validGameSnapshot({...bus,gamePlayers:[]}, 'blobfahrer'),false)
  assert.equal(validGameSnapshot({...bus,feedback:{text:'',kind:'invalid'}}, 'blobfahrer'),false)
})

test('phase-specific state checks prevent invalid card access', () => {
  const card = {id:'0-heart-7',value:7,numericValue:7,label:'7',suit:'heart',suitLabel:'Herz',symbol:'♥',color:'red'}
  assert.equal(validGameSnapshot({...blobben,phase:'card',drawnSlot:null},'klatschen'),false)
  assert.equal(validGameSnapshot({...blobben,phase:'card',drawnSlot:0,currentCardId:null},'klatschen'),true)
  assert.equal(validGameSnapshot({...bus,phase:'questions',questionIndex:4},'blobfahrer'),false)
  assert.equal(validGameSnapshot({...bus,phase:'questions',answered:true,hand:[]},'blobfahrer'),false)
  assert.equal(validGameSnapshot({...bus,phase:'questions',answered:false,questionIndex:1,hand:[]},'blobfahrer'),false)
  assert.equal(validGameSnapshot({...bus,phase:'questions',answered:false,questionIndex:1,hand:[card]},'blobfahrer'),true)
  assert.equal(validGameSnapshot({...bus,phase:'pyramid',pyramidCards:[card]},'blobfahrer'),false)
  assert.equal(validGameSnapshot({...bus,phase:'pyramid',pyramidCards:Array(10).fill(card)},'blobfahrer'),true)
  assert.equal(validGameSnapshot({...bus,phase:'bus',busProgress:1,busCards:[]},'blobfahrer'),false)
  assert.equal(validGameSnapshot({...bus,phase:'bus',busProgress:1,busCards:[card]},'blobfahrer'),true)
})
