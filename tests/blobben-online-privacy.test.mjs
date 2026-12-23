import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
const db = new PGlite()
const A='00000000-0000-4000-8000-000000000001', B='00000000-0000-4000-8000-000000000002', C='00000000-0000-4000-8000-000000000003'
await db.exec(`create role anon; create role authenticated; create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;
insert into auth.users values ('${A}'),('${B}'),('${C}'); create publication supabase_realtime;`)
const sql=await fs.readFile(new URL('../supabase-schema.sql',import.meta.url),'utf8')
await db.exec(sql); await db.exec(sql)
async function user(id){await db.exec(`reset role; set request.jwt.claim.sub='${id??''}'; set role ${id?'authenticated':'anon'}`)}
const query=async(q,p=[]) => (await db.query(q,p)).rows
// Avatar IDs are explicit fresh-room claims; duplicate rejection is scoped
// per lobby. Existing members reconnect without changing their stored slot.
const createLobby=async (name,avatar,game='klatschen')=>(await query('select * from public.blobba_create_group($1,$2,$3)',[game,name,avatar]))[0]
const joinLobby=async (room,name,avatar)=>query('select * from public.blobba_join_group($1,$2,$3)',[room.invite_code,name,avatar])
const invitation=async(room)=>(await query('select public.blobba_available_slots($1) as info',[room.invite_code]))[0].info
const members=async(room)=>query('select user_id,name,avatar_id,slot_id from public.game_members where group_id=$1 order by user_id',[room.id])
await user(A)
for (const invalid of [null,'','INVALID','octi-cowboy ']) await assert.rejects(createLobby('Host',invalid),/gültiges Profilbild/)
const avatarRoom=await createLobby('Host','octi-cowboy')
assert.deepEqual((await invitation(avatarRoom)).taken_avatar_ids,[])
await user(B)
assert.deepEqual((await invitation(avatarRoom)).taken_avatar_ids,['octi-cowboy'])
await assert.rejects(joinLobby(avatarRoom,'First','octi-cowboy'),/bereits vergeben/)
await assert.rejects(joinLobby(avatarRoom,'First',null),/gültiges Profilbild/)
await joinLobby(avatarRoom,'First','bier')
await user(C)
// The second competing request cannot claim an avatar after the first commit;
// the real RPC serializes contenders using SELECT ... FOR UPDATE on the room.
await assert.rejects(joinLobby(avatarRoom,'Second','bier'),/bereits vergeben/)
assert.deepEqual((await invitation(avatarRoom)).taken_avatar_ids,['bier','octi-cowboy'])
assert.equal((await invitation(avatarRoom)).own_slot_id,null)
await user(B)
assert.deepEqual((await invitation(avatarRoom)).taken_avatar_ids,['octi-cowboy'])
await joinLobby(avatarRoom,'Do not overwrite','octi-cowboy')
assert.deepEqual((await members(avatarRoom)).find(m=>m.user_id===B),{user_id:B,name:'First',avatar_id:'bier',slot_id:B})
const separate=await createLobby('Different lobby','bier','blobfahrer')
assert.equal(separate.game_key,'blobfahrer')
await query('select public.blobba_leave_group($1)',[avatarRoom.id])
await user(C)
assert.deepEqual((await invitation(avatarRoom)).taken_avatar_ids,['octi-cowboy'])
await joinLobby(avatarRoom,'Second','bier')
assert.equal((await members(avatarRoom)).find(m=>m.user_id===C).avatar_id,'bier')
// Model pre-migration legacy records (duplicate and missing IDs); reinstall
// must leave them intact, while new contenders still cannot take an occupied ID.
await db.exec('reset role')
await db.query('update public.game_members set avatar_id=$1 where group_id=$2 and user_id=$3',['octi-cowboy',avatarRoom.id,C])
await db.query('insert into public.game_members(group_id,user_id,name,avatar_id,is_host) values($1,$2,$3,null,false)',[avatarRoom.id,B,'Legacy null'])
await db.exec(sql)
await user(B)
await joinLobby(avatarRoom,'Replacement','octi-pirate')
assert.equal((await members(avatarRoom)).find(m=>m.user_id===B).avatar_id,null)
await user(C)
assert.equal((await members(avatarRoom)).filter(m=>m.avatar_id==='octi-cowboy').length,2)
await user(null)
await assert.rejects(invitation(avatarRoom))
console.log('PASS explicit validated avatar IDs, first winner duplicate rejection, reconnect identity preservation, room isolation, leave release, legacy null/duplicate compatibility and anonymous denial')

await user(A)
const [room]=await query('select * from public.blobba_create_group($1,$2,$3)',['klatschen','Alice','octi-cowboy'])
await user(B)
await query('select * from public.blobba_join_group($1,$2,$3)',[room.invite_code,'Bob','octi-pirate'])
const snapshot=async()=> (await query('select * from public.blobba_get_group($1)',[room.id]))[0].game_state
const publicState=async()=> (await query('select game_state from public.game_groups where id=$1',[room.id]))[0].game_state
const write=async (state,status='playing') => query('select public.blobba_update_blobben($1,$2,$3)',[room.id,state===null?null:JSON.stringify(state),status])
await user(A)
let state={phase:'turn',players:[{id:A,heldCards:[],detectiveTask:null},{id:B,heldCards:[],detectiveTask:null}],currentPlayerIndex:0,deck:['green-detective','green-detective','green-detective'],drawIndex:0,remainingSlots:[0,1,2],currentCardId:null,usedDetectiveTaskIds:[]}
await write(state)
state=await snapshot()
assert.deepEqual(state.deck,['green-detective','hidden','hidden'])
await user(B)
assert.deepEqual((await snapshot()).deck,['hidden','hidden','hidden'])
await assert.rejects(write(state))
await assert.rejects(query('select * from blobba_private.klatschen_states'))
await user(A)
state.phase='card'; state.drawIndex=1; state.currentCardId='green-detective'; state.currentDetectiveTask='Secret mission'; state.players[0].detectiveTask={task:'Secret mission',turnsRemaining:4,rounds:2}; state.players[0].heldCards=['secret-card']; state.usedDetectiveTaskIds=['secret-id']; state.drawnSlot=0; state.remainingSlots=[1,2]
await write(state)
assert.equal((await snapshot()).currentCardId,'green-detective')
assert.equal((await snapshot()).currentDetectiveTask,'Secret mission')
assert.equal((await publicState()).currentCardId,null)
await user(B)
let seen=await snapshot()
assert.equal(seen.currentCardId,null); assert.equal(seen.phase,'card'); assert.equal(seen.currentDetectiveTask,null); assert.deepEqual(seen.players[0].heldCards,[]); assert.deepEqual(seen.usedDetectiveTaskIds,[])
assert.equal((await publicState()).currentCardId,null); assert.ok(!JSON.stringify(await publicState()).includes('Secret mission'))
assert.equal((await query('select * from public.blobba_join_group($1,$2,$3)',[room.invite_code,'Bob',null]))[0].game_state.currentCardId,null)
await user(A)
state=await snapshot(); state.phase='turn'; state.currentCardId=null; state.currentDetectiveTask=null; state.currentPlayerIndex=1; state.players[0].detectiveTask.turnsRemaining=3; await write(state)
await user(B)
state=await snapshot(); assert.equal(state.players[0].detectiveTask.task,''); assert.equal(state.deck[1],'green-detective')
state.phase='card'; state.drawIndex=2; state.currentCardId='green-detective'; state.currentDetectiveTask='Bob mystery'; state.players[1].detectiveTask={task:'Bob mystery',turnsRemaining:4,rounds:2}; state.drawnSlot=1; state.remainingSlots=[2]; await write(state)
await user(A)
seen=await snapshot(); assert.equal(seen.currentCardId,null); assert.equal(seen.currentDetectiveTask,null); assert.ok(!JSON.stringify(seen).includes('Bob mystery'))
await assert.rejects(write(state)); assert.equal((await query('update public.game_groups set game_state=$1 where id=$2 returning id',[JSON.stringify(state),room.id])).length,0)
await user(B)
state=await snapshot(); state.phase='turn'; state.currentPlayerIndex=0; state.currentCardId=null; state.currentDetectiveTask=null; state.players[0].detectiveTask.turnsRemaining=2; await write(state)
await user(A)
seen=await snapshot(); assert.equal(seen.players[0].detectiveTask.task,'Secret mission'); assert.equal(seen.players[1].detectiveTask.task,''); assert.equal(seen.deck[2],'green-detective')
await user(C); await assert.rejects(snapshot()); await assert.rejects(write(state))
await user(null); await assert.rejects(snapshot())
console.log('PASS install/reinstall, both turn directions, current-card privacy, mission preservation, shared Realtime projection, deck masking, host/direct write and outsider denial')

await user(A)
const [hybrid]=await query('select * from public.blobba_create_hybrid($1,$2,$3,$4)',[JSON.stringify({
  phase:'card',players:[{id:'slot-a',name:'Alice',heldCards:[],detectiveTask:null},{id:'slot-b',name:'Bob',heldCards:[],detectiveTask:null},{id:'slot-c',name:'Carol',heldCards:[],detectiveTask:null}],
  currentPlayerIndex:1,deck:['green-detective','green-detective','green-detective'],drawIndex:1,
  remainingSlots:[1,2],currentCardId:'green-detective',currentDetectiveTask:'private existing card',
  drawnSlot:0,usedDetectiveTaskIds:[]
}),'Alice',null,'slot-a'])
assert.equal(hybrid.is_hybrid,true)
const hSnapshot=async()=>(await query('select * from public.blobba_get_group($1)',[hybrid.id]))[0]
const hWrite=async(s)=>query('select public.blobba_update_blobben($1,$2,$3)',[hybrid.id,JSON.stringify(s),'playing'])
const hSlots=async()=>(await query('select public.blobba_available_slots($1) as info',[hybrid.invite_code]))[0].info
assert.equal((await hSnapshot()).game_state.currentDetectiveTask,'private existing card')
await user(B)
const choices=await hSlots()
assert.equal(choices.group_id,hybrid.id); assert.deepEqual(choices.slots.map(p=>p.id),['slot-c']); assert.deepEqual(choices.taken_avatar_ids,[])
assert.ok(!JSON.stringify(choices).includes('private existing card'))
await assert.rejects(query('select * from public.blobba_claim_slot($1,$2)',[hybrid.invite_code,'slot-b']))
await query('select * from public.blobba_claim_slot($1,$2)',[hybrid.invite_code,'slot-c'])
assert.equal((await hSlots()).own_slot_id,'slot-c')
assert.equal((await hSnapshot()).game_state.currentCardId,null)
await user(C)
await assert.rejects(query('select * from public.blobba_claim_slot($1,$2)',[hybrid.invite_code,'slot-c']))
await user(A)
let hs=(await hSnapshot()).game_state
hs.phase='turn'; hs.currentCardId=null; hs.currentDetectiveTask=null; hs.drawnSlot=null; hs.currentPlayerIndex=2
await hWrite(hs)
await user(C)
assert.deepEqual((await hSlots()).slots.map(p=>p.id),['slot-b'])
await query('select * from public.blobba_claim_slot($1,$2)',[hybrid.invite_code,'slot-b'])
await user(B)
hs=(await hSnapshot()).game_state
assert.equal(hs.deck[1],'green-detective')
hs.phase='card'; hs.drawIndex=2; hs.currentCardId='green-detective'; hs.currentDetectiveTask='Only Carol'; hs.drawnSlot=1; hs.remainingSlots=[2]
await hWrite(hs)
await user(A)
assert.equal((await hSnapshot()).game_state.currentCardId,null)
await assert.rejects(hWrite(hs))
await query('select public.blobba_transfer_offline($1,$2)',[hybrid.id,'slot-c'])
assert.equal((await hSnapshot()).status,'finished')
assert.equal((await hSnapshot()).game_state.offlineTransferSlotId,'slot-c')
await assert.rejects(query('select public.blobba_take_offline($1)',[hybrid.id]))
await user(C); await assert.rejects(query('select public.blobba_take_offline($1)',[hybrid.id]))
await user(B)
const taken=(await query('select public.blobba_take_offline($1) as state',[hybrid.id]))[0].state
assert.equal(taken.currentDetectiveTask,'Only Carol')
assert.equal(taken.drawIndex,2); assert.equal(taken.deck.length,3); assert.equal(taken.players.length,3)
assert.equal((await hSnapshot()).game_state.offlineTransferUserId,B)
await assert.rejects(hWrite(hs))
assert.deepEqual((await query('select public.blobba_take_offline($1) as state',[hybrid.id]))[0].state,taken)
console.log('PASS hybrid conversion preserves active card; free slots, conflicting claims, host control for unclaimed players, role switch, transfer freeze, recipient-only retryable transfer')

// A player disconnects while a private card is open. Their slot survives,
// the admin receives that very card, a connected spectator still does not.
await user(A)
const departureRoom=await createLobby('Admin','octi-cowboy')
await user(B); await joinLobby(departureRoom,'Disconnected','octi-pirate')
await user(C); await joinLobby(departureRoom,'Watching','octi-robot')
const dSnapshot=async()=>(await query('select * from public.blobba_get_group($1)',[departureRoom.id]))[0]
const dWrite=async(state)=>query('select public.blobba_update_blobben($1,$2,$3)',[departureRoom.id,JSON.stringify(state),'playing'])
await user(A)
const roster=[A,B,C].map((id,i)=>({id,name:'Player',avatar:['https://nik-1502.github.io/BLOBBA/assets/octi-cowboy-C4eR8pBD.webp','https://blobba-aurora-design-test.waxyfreesia256.chatgpt.site/assets/octi-pirate.test.webp','http://127.0.0.1:4182/assets/octi-classic.webp'][i],avatarColor:'#123456',heldCards:[],detectiveTask:null,drinks:0,partnerIds:[]}))
let d={phase:'turn',players:roster,currentPlayerIndex:0,deck:['green-detective','green-detective','green-detective'],drawIndex:0,remainingSlots:[0,1,2],currentCardId:null,drawnSlot:null,usedDetectiveTaskIds:[]}
await dWrite(d)
// Invalid slot IDs, giant/markup payloads and tampered draw counters are rejected.
d=(await dSnapshot()).game_state
for (const mutate of [
  x=>{x.players[1].id='unclaimed-injected'},
  x=>{x.players[1].avatar='x" onerror="alert(1)'},
  x=>{x.players[0].avatarColor='red; background:url(https://example.com)'},
  x=>{x.currentPlayerIndex=99},
  x=>{x.remainingSlots=[0,0,2]},
  x=>{x.drawIndex=3}
]) { const malformed=structuredClone(d); mutate(malformed); await assert.rejects(dWrite(malformed)); }
d.phase='card'; d.drawIndex=1; d.drawnSlot=0; d.remainingSlots=[1,2]; d.currentCardId='green-detective'; d.currentDetectiveTask='Admin card'; await dWrite(d)
d=(await dSnapshot()).game_state; d.phase='turn'; d.currentPlayerIndex=1; d.currentCardId=null; d.currentDetectiveTask=null; d.drawnSlot=null; await dWrite(d)
await user(B)
d=(await dSnapshot()).game_state; d.phase='card'; d.drawIndex=2; d.drawnSlot=1; d.remainingSlots=[2]; d.currentCardId='green-detective'; d.currentDetectiveTask='Disconnected players private card'; d.players[1].detectiveTask={task:'Disconnected players private card',rounds:2,turnsRemaining:6}; await dWrite(d)
await query('select public.blobba_leave_group($1)',[departureRoom.id]); await assert.rejects(dSnapshot())
await user(A)
let takeover=await dSnapshot(); assert.equal(takeover.is_hybrid,true); assert.equal(takeover.game_state.players.length,3); assert.equal(takeover.game_state.currentPlayerIndex,1); assert.equal(takeover.game_state.currentCardId,'green-detective'); assert.equal(takeover.game_state.currentDetectiveTask,'Disconnected players private card')
await user(C); assert.equal((await dSnapshot()).game_state.currentCardId,null)
await user(B); assert.equal((await invitation(departureRoom)).slots.length,0)
await user(A)
d=(await dSnapshot()).game_state; d.phase='turn'; d.currentPlayerIndex=2; d.currentCardId=null; d.currentDetectiveTask=null; d.drawnSlot=null; await dWrite(d)
await user(B); assert.deepEqual((await invitation(departureRoom)).slots.map(p=>p.id),[B]); await query('select * from public.blobba_claim_slot($1,$2)',[departureRoom.invite_code,B])
assert.equal((await dSnapshot()).game_state.players.length,3)
await user(A); await query('select public.blobba_leave_group($1)',[departureRoom.id])
await user(C); const newHost=await dSnapshot(); assert.equal(newHost.host_user_id,C); assert.equal(newHost.game_state.players.length,3)
assert.deepEqual((await invitation(departureRoom)).slots.map(p=>p.id),[A])
console.log('PASS preserve departed player and active card, admin takeover, reconnect, new host, malicious roster/state rejected')

await user(A)
const busRoom=await createLobby('Driver','bier','blobfahrer')
await user(B); await joinLobby(busRoom,'Passenger','shot')
await user(A)
const busCard={id:'0-heart-7',value:7,numericValue:7,label:'7',color:'red',suit:'heart',suitLabel:'Herz',symbol:'♥'}
const busState={phase:'player-intro',deck:[busCard],gamePlayers:[A,B].map(id=>({id,name:'Driver',avatar:'https://nik-1502.github.io/BLOBBA/assets/bier-BZzhaXXq.png',avatarColor:'#123456',drinks:0,hand:[],questionResults:[]})),currentPlayerIndex:0,busDriverIndex:0,finalResult:'',questionIndex:0,hand:[],questionResults:[],answered:false,feedback:{text:'',kind:'info'},pyramidCards:[],pyramidProgress:0,pyramidHits:[],pyramidDecision:null,busCards:[],busProgress:0,busFailed:false,busLost:false,busFeedbackPending:false,busfahrerUsedCards:[]}
const busWrite=async(state)=>query('update public.game_groups set status=$1,game_state=$2 where id=$3 returning id',['playing',JSON.stringify(state),busRoom.id])
assert.equal((await busWrite(busState)).length,1)
for(const mutate of [s=>{s.deck[0].label='<img src=x onerror=alert(1)>'},s=>{s.gamePlayers[0].avatar='https://untrusted.example/assets/spy.png'},s=>{s.gamePlayers[1].id='spoof'},s=>{s.currentPlayerIndex=3}]) {
 const invalid=structuredClone(busState); mutate(invalid); await assert.rejects(busWrite(invalid))
}
console.log('PASS Busfahrer valid card state and untrusted card/asset/roster data rejected')

await user(A)
const missionRoom=await createLobby('Mission A','octi-cowboy')
await user(B); await joinLobby(missionRoom,'Mission B','octi-pirate')
const mSnapshot=async()=>(await query('select * from public.blobba_get_group($1)',[missionRoom.id]))[0]
const mWrite=async(state)=>{
  const {detectiveTaskCandidates,...payload}=state
  return detectiveTaskCandidates
    ? query('select public.blobba_update_private_mission($1,$2,$3,$4)',[missionRoom.id,JSON.stringify(payload),'playing',JSON.stringify(detectiveTaskCandidates)])
    : query('select public.blobba_update_blobben($1,$2,$3)',[missionRoom.id,JSON.stringify(payload),'playing'])
}
const pool=[{id:'m-1',text:'Task alpha'},{id:'m-2',text:'Task beta'},{id:'m-3',text:'Task gamma'}]
await user(A)
let ms={phase:'turn',players:[A,B].map(id=>({id,name:'Mission player',avatar:'',avatarColor:'#123456',heldCards:[],detectiveTask:null,partnerIds:[],drinks:0})),currentPlayerIndex:0,deck:['green-detective','green-detective'],drawIndex:0,remainingSlots:[0,1],drawnSlot:null,currentCardId:null,usedDetectiveTaskIds:[]}
await mWrite(ms)
ms=(await mSnapshot()).game_state
ms.phase='card';ms.drawIndex=1;ms.drawnSlot=0;ms.remainingSlots=[1];ms.currentCardId='green-detective';ms.currentDetectiveTask='Task alpha';ms.players[0].detectiveTask={task:'Task alpha',turnsRemaining:4,rounds:2};ms.usedDetectiveTaskIds=['m-1'];ms.detectiveTaskCandidates=pool
await mWrite(ms); assert.equal((await mSnapshot()).game_state.currentDetectiveTask,'Task alpha')
assert.equal((await mSnapshot()).game_state.detectiveTaskCandidates,undefined)
await user(B); assert.equal((await mSnapshot()).game_state.currentDetectiveTask,null)
await user(A); ms=(await mSnapshot()).game_state;ms.phase='turn';ms.currentPlayerIndex=1;ms.currentCardId=null;ms.currentDetectiveTask=null;ms.drawnSlot=null;await mWrite(ms)
await user(B);ms=(await mSnapshot()).game_state;ms.phase='card';ms.drawIndex=2;ms.drawnSlot=1;ms.remainingSlots=[];ms.currentCardId='green-detective';ms.currentDetectiveTask='Task alpha';ms.players[1].detectiveTask={task:'Task alpha',turnsRemaining:4,rounds:2};ms.usedDetectiveTaskIds=['m-1'];ms.detectiveTaskCandidates=pool;await mWrite(ms)
const assigned=(await mSnapshot()).game_state
assert.notEqual(assigned.currentDetectiveTask,'Task alpha')
assert.ok(['Task beta','Task gamma'].includes(assigned.currentDetectiveTask))
assert.equal(assigned.players[1].detectiveTask.task,assigned.currentDetectiveTask)
assert.equal(assigned.detectiveTaskCandidates,undefined);assert.deepEqual(assigned.usedDetectiveTaskIds,[])
await user(A);assert.equal((await mSnapshot()).game_state.currentDetectiveTask,null)
const visible=(await query('select game_state from public.game_groups where id=$1',[missionRoom.id]))[0].game_state
assert.equal(visible.detectiveTaskCandidates,undefined);assert.ok(!JSON.stringify(visible).includes(assigned.currentDetectiveTask))
console.log('PASS private mission pool prevents repeated prompts and never leaks candidate history')
await db.close()
