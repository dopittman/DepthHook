import test from 'node:test'
import assert from 'node:assert/strict'
import { beginSurvey, decodeProfile, endSurvey, freshProfile, settleSurvey } from '../dist/contract.js'
import { startExpedition, expeditionOptions, settleExpeditionEvent } from '../dist/expedition-profile.js'
import { createExpeditionRun } from '../dist/hollow-encounter.js'
import { createDiveRun } from '../dist/dive.js'
import { diveRecordings } from '../dist/dive-fixture.js'
import { fieldRegion, fieldAction, quarryIds, quarries, quarryStage, kitSets, fitFieldKit, kitAccess, toolPassages } from '../dist/field-kit.js'
import { allOrders, regionForOrder } from '../dist/campaign-content.js'
import { tileSegmentClear } from '../dist/cavern.js'

function verge() {
  let p = beginSurvey(freshProfile(),42)
  return endSurvey(settleSurvey(p,p.survey.attemptId,'hauled','chain-eater',98))
}
function event(p,type,extra={}) { return settleExpeditionEvent(p,p.campaign.active.id,{type,...extra}) }
function bank(p,order,id) { return event(startExpedition(p,order,42),'banked',{targetId:id}) }
const dt = 1000/30

test('11 staged quarry trails plus White Eel, nine distinct set pieces, tool gates and tamper rejection',()=>{
  let p = verge()
  assert.throws(()=>fitFieldKit(p,{lamp:'wake'}))
  assert.throws(()=>fitFieldKit(freshProfile(),{lamp:'brine'}))
  p=bank(bank(bank(p,'mawspawn','mawspawn'),'ossuary-saint','ossuary-saint'),'veil-leviathan','hollow-leviathan')
  assert.equal(kitAccess(p).gear.length,4)
  assert.equal(quarryIds.length,11)
  for (const id of quarryIds) {
    const q=quarries[id], order=Object.keys(allOrders).find(k=>allOrders[k].targets.length===1&&allOrders[k].targets[0]===q.target)
    p=fitFieldKit(p,{lamp:q.lamp,tool:'brake',pin:id})
    for (const stage of ['sign','sight','hunt']) {
      p=startExpedition(p,order,42)
      assert.equal(p.campaign.active.kit.quarry.stage,stage)
      assert.throws(()=>fitFieldKit(p,{}))
      if(stage==='hunt') p=event(p,'banked',{targetId:q.target})
      else {
        p=event(p,'field-note')
        assert.ok(expeditionOptions(decodeProfile(structuredClone(p))).fieldNote)
        p=event(p,'aborted')
      }
    }
    assert.equal(quarryStage(p,id),'caught')
    const next=startExpedition(p,order,42)
    assert.equal(next.campaign.active.kit.quarry,undefined)
  }
  assert.equal(kitSets(p).filter(s=>s.complete).length,3)
  assert.deepEqual(decodeProfile(structuredClone(p)),p)
  const bad=structuredClone(p)
  bad.campaign.history.find(r=>r.kit?.quarry).kit.quarry.stage='hunt'
  assert.throws(()=>decodeProfile(bad))
  assert.equal(fieldAction({tool:'brake',sets:['keel','drift']}).relief,36)
  assert.equal(fieldAction({tool:'brake',sets:['keel','drift']}).cooldown,180)
  assert.equal(fieldAction({tool:'chime',sets:['vesper']}).damage,18)
})

test('each equipped boss tool opens its own connected passage across seeds and keeps both expansion seals intact',()=>{
  for (const order of ['mawspawn','ossuary-saint','veil-leviathan']) for (const seed of [0,1,42,84,999]) {
    const region=regionForOrder(order,seed), gate=toolPassages[region.id], open=fieldRegion(region,gate.tool)
    const a={x:(gate.first-.5)*48,y:(gate.row+.5)*48}, b={x:(gate.last+1.5)*48,y:a.y}
    assert.equal(tileSegmentClear(region.rows,48,a,b,5),false)
    assert.equal(tileSegmentClear(open.rows,48,a,b,5),true)
    assert.deepEqual(open.sealedGates,region.sealedGates)
    assert.equal(fieldRegion(region,'brake'),region)
  }
})

test('Salt Witness signs, sighting and named haul use three physical excursions with identical 30/60 Hz recordings',()=>{
  let p=fitFieldKit(bank(verge(),'mawspawn','mawspawn'),{lamp:'choir',tool:'brake',pin:'chalk-pilgrim'})
  for(const stage of ['sign','sight','hunt']) {
    p=startExpedition(p,'ossuary-bargain',42)
    const options=expeditionOptions(p), run=createExpeditionRun(options)
    let s=run.snapshot()
    const cmd=(type,extra={})=>run.enqueue({type,tick:s.tick+1,...extra})
    const step=()=>{s=run.advance(dt)}
    function swim(x,y,condition) {
      for(let i=0;i<600;i++) {
        const dx=x-s.hook.x,dy=y-s.hook.y,d=Math.hypot(dx,dy)
        if(condition ? condition(s):d<9) return
        cmd('steer',{x:dx/Math.max(20,d),y:dy/Math.max(20,d)})
        step()
      }
      assert.fail('Failed approach '+stage)
    }
    swim(216,172);swim(216,360);cmd('dock');step()
    if(stage==='hunt') {
      assert.equal(s.targets.find(t=>t.id==='salt-witness').name,'Chalk Pilgrim')
      swim(264,456,s=>s.bargain==='offered')
      cmd('haul');cmd('reel-start');step()
      assert.ok(s.second.eligible)
      cmd('utility-two');step()
      assert.ok(s.second.cooldownTicks>0)
      for(let i=0;i<500&&s.phase==='reeling';i++) step()
      assert.equal(s.phase,'hauled')
    } else {
      swim(264,456,s=>s.quarry.observed)
      cmd('abort');step()
      assert.equal(s.phase,'aborted')
    }
    for(const hz of [30,60]) {
      const replay=createExpeditionRun(options)
      for(const c of run.commands()) replay.enqueue(c)
      for(let i=0;i<s.tick*hz/30;i++) replay.advance(1000/hz)
      assert.deepEqual(replay.snapshot(),s)
      assert.deepEqual(replay.events(),run.events())
      replay.dispose()
    }
    const id=p.campaign.active.id
    for(const e of run.events()) p=settleExpeditionEvent(p,id,{...e,integrity:s.integrity})
    run.dispose()
  }
  assert.equal(quarryStage(p,'chalk-pilgrim'),'caught')
  assert.equal(kitSets(p).find(s=>s.id==='keel').owned.length,1)
  assert.deepEqual(decodeProfile(structuredClone(p)),p)
})

test('Verge lamp changes the Ember Wisp pool and the second utility shares exact timing at 30 and 60 fps',()=>{
  const kit={lamp:'brine',tool:'brake',sets:[]}
  const checkpoint={kit,capturedIds:[],integrity:100,lantern:{fuel:100,dimmed:false,serviceUsed:false}}
  const plain=createDiveRun(42,[],{},2,{...checkpoint,kit:undefined})
  const lit=createDiveRun(42,[],{},2,checkpoint)
  assert.ok(lit.snapshot().targets.length>plain.snapshot().targets.length)
  lit.dispose();plain.dispose()
  const fixture=diveRecordings.find(f=>f.commands.some(c=>c.type==='reel-start')&&f.expectedEvents.includes('hauled')) ??
    diveRecordings.find(f=>f.commands.some(c=>c.type==='reel-start'))
  const run=createDiveRun(fixture.seed,fixture.commands,fixture.tuning??{},2,checkpoint)
  let snapshot=run.snapshot()
  for(let i=0;i<600&&!snapshot.second.eligible;i++) snapshot=run.advance(dt)
  assert.ok(snapshot.second.eligible)
  run.enqueue({type:'utility-two',tick:snapshot.tick+1})
  snapshot=run.advance(dt)
  assert.ok(run.events().some(e=>e.type==='field-utility'))
  const replay=createDiveRun(fixture.seed,run.commands(),fixture.tuning??{},2,checkpoint)
  for(let i=0;i<snapshot.tick*2;i++) replay.advance(dt/2)
  assert.deepEqual(replay.snapshot(),snapshot)
  run.dispose();replay.dispose()
})

test('a lower passage requires its previous boss clear, line of sight and a manual command inside the chamber',()=>{
  for(const [order,bank,path] of [
    ['carry','rib-landing',[[590,504],[360,504],[360,692],[504,692],[504,792]]],
    ['ossuary-carry','choir-landing',[[216,417],[504,444],[504,620],[504,744]]],
  ]) for(const open of [false,true]) {
    const options={order,seed:42,start:bank,mooringOpen:true,exitOpen:open}
    const run=createExpeditionRun(options)
    let s=run.snapshot()
    const cmd=(type,args={})=>run.enqueue({type,tick:s.tick+1,...args})
    const step=()=>{s=run.advance(dt)}
    cmd('cross-passage');step()
    assert.equal(s.phase,'steering')
    for(const [x,y] of path) {
      for(let i=0;i<400;i++) {
        const dx=x-s.hook.x,dy=y-s.hook.y,d=Math.hypot(dx,dy)
        if(d<10) break
        cmd('steer',{x:dx/Math.max(20,d),y:dy/Math.max(20,d)})
        step()
      }
    }
    assert.equal(s.exit.nearby,true)
    cmd('cross-passage');step()
    assert.equal(s.phase,open?'crossed':'steering')
    assert.equal(run.events().some(e=>e.type==='passage-crossed'),open)
    for(const rate of [30,60]) {
      const replay=createExpeditionRun(options)
      for(const c of run.commands()) replay.enqueue(c)
      for(let t=0;t<s.tick*rate/30;t++) replay.advance(1000/rate)
      assert.deepEqual(replay.snapshot(),s)
      assert.deepEqual(replay.events(),run.events())
      replay.dispose()
    }
    run.dispose()
  }
})
