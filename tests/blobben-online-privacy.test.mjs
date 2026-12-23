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
state.phase='card'; state.drawIndex=1; state.currentCardId='green-detective'; state.currentDetectiveTask='Secret mission'; state.players[0].detectiveTask={task:'Secret mission',turnsRemaining:4,rounds:2}; state.players[0].heldCards=['secret-card']; state.usedDetectiveTaskIds=['secret-id']; state.drawnSlot=0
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
state.phase='card'; state.drawIndex=2; state.currentCardId='green-detective'; state.currentDetectiveTask='Bob mystery'; state.players[1].detectiveTask={task:'Bob mystery',turnsRemaining:4,rounds:2}; await write(state)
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
hs.phase='card'; hs.drawIndex=2; hs.currentCardId='green-detective'; hs.currentDetectiveTask='Only Carol'; hs.drawnSlot=1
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
await db.close()
