import test from 'node:test'
import assert from 'node:assert/strict'
import { decodeBlobbenSave, validOfflineBlobbenState } from '../src/blobben-save.ts'

const player={id:'p',name:'P',avatar:'',avatarColor:'#123456',heldCards:[],partnerIds:[],drinks:0}
const valid={phase:'card',players:[player],currentPlayerIndex:0,deck:['self-1','self-2'],drawIndex:1,remainingSlots:[1],currentCardId:'self-1',drawnSlot:0,selectedTargetIndex:null,openedHeldCardId:null,openedHeldCardOwnerId:null}
const wrap=(state,freshTransfer=false)=>JSON.stringify({state,avatarIds:['octi-classic'],freshTransfer})
test('real local round retains open card, roster, remaining slots and avatar ID on reload',()=>{
 const restored=decodeBlobbenSave(wrap(valid))
 assert.equal(restored.state.currentCardId,'self-1')
 assert.deepEqual(restored.state.remainingSlots,[1])
 assert.equal(restored.avatarIds[0],'octi-classic')
 assert.equal(validOfflineBlobbenState(valid),true)
})
test('local restore accepts legacy optional player fields but rejects corrupt or private projections',()=>{
 const legacy=structuredClone(valid); delete legacy.players[0].partnerIds; delete legacy.players[0].heldCards
 assert.deepEqual(decodeBlobbenSave(wrap(legacy)).state.players[0].heldCards,[])
 for(const state of [
   {...valid,deck:['hidden','hidden'],currentCardId:null},
   {...valid,remainingSlots:[0]},
   {...valid,remainingSlots:[1,1]},
   {...valid,deck:['unknown','self-2']},
   {...valid,currentPlayerIndex:9},
   {...valid,currentCardId:null},
   {...valid,players:[null]},
   {...valid,players:[{...player,heldCards:3}]}
 ]) assert.equal(decodeBlobbenSave(wrap(state)),null)
 assert.equal(decodeBlobbenSave('broken'),null)
})
test('a fresh transferred round can resume before drawing, ordinary untouched setup cannot',()=>{
 const fresh={...valid,phase:'turn',drawIndex:0,remainingSlots:[0,1],drawnSlot:null,currentCardId:null}
 assert.equal(decodeBlobbenSave(wrap(fresh)),null)
 assert.ok(decodeBlobbenSave(wrap(fresh,true)))
})
