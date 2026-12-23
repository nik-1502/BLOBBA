import test from 'node:test'
import assert from 'node:assert/strict'
import { shouldReloadVersion } from '../src/appUpdates.ts'
const old='1'.repeat(64), fresh='2'.repeat(64)
test('a fresh build reloads the same shortcut at home or a restorable game',()=>{
  for(const hash of ['','#klatschen','#busfahrer','#klatschen-online?invite=ABC']) assert.equal(shouldReloadVersion(old,fresh,null,hash),true)
  for(const hash of ['#profile','#klatschen-offline','#klatschen-menu?invite=ABC']) assert.equal(shouldReloadVersion(old,fresh,null,hash),false)
})
test('matching, malformed or already attempted versions never cause a reload loop',()=>{
  assert.equal(shouldReloadVersion(old,old,null,''),false)
  assert.equal(shouldReloadVersion(old,fresh,fresh,''),false)
  assert.equal(shouldReloadVersion(old,'invalid',null,''),false)
  assert.equal(shouldReloadVersion(old,null,null,''),false)
})
