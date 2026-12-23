import test from 'node:test'
import assert from 'node:assert/strict'
import { directionalTarget, isTvBrowser } from '../src/tvNavigation.ts'
const rect=(x,y,w=100,h=50)=>({left:x,top:y,right:x+w,bottom:y+h})
test('TV directional navigation prioritizes the aligned row or column',()=>{
  const origin=rect(100,100)
  assert.equal(directionalTarget(origin,[rect(0,20),rect(100,0),rect(350,0)],'ArrowUp'),1)
  assert.equal(directionalTarget(origin,[rect(0,100),rect(0,200),rect(300,100)],'ArrowLeft'),0)
  assert.equal(directionalTarget(origin,[rect(205,170),rect(330,100)],'ArrowRight'),1)
  assert.equal(directionalTarget(origin,[rect(10,220),rect(100,250)],'ArrowDown'),1)
})
test('TV navigation does not wrap or move sideways at an edge',()=>{
  assert.equal(directionalTarget(rect(0,0),[rect(100,0),rect(0,100)],'ArrowUp'),-1)
  assert.equal(directionalTarget(rect(0,0),[rect(100,0),rect(0,100)],'ArrowLeft'),-1)
})
test('TV detection is limited to TV browser identifiers',()=>{
  assert.equal(isTvBrowser('Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.41'),true)
  assert.equal(isTvBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) AppleWebKit'),false)
})
