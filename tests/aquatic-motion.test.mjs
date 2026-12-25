import assert from 'node:assert/strict'
import test from 'node:test'
import { createSwimmer, swimHeading } from '../dist/aquatic-motion.js'
import { createDiveRun } from '../dist/dive.js'
import { createExpeditionRun } from '../dist/hollow-encounter.js'
import { regionForOrder } from '../dist/campaign-content.js'
import { canOccupy, tileSegmentClear } from '../dist/cavern.js'
import { diveRecordings } from '../dist/dive-fixture.js'

const cruise = {x:600,y:600}, exposed = {x:230,y:200}
const open = () => true
const species = ['wisp','ember-wisp','gutfin','shardback','chain-eater','white-eel','mawspawn','salt-witness','ossuary-saint','hollow-leviathan']

test('authored strokes turn through eight compass directions and prey reacts only to a visible hook',()=>{
  for (let i=0;i<8;i++) assert.equal(swimHeading(Math.cos(i*Math.PI/4),Math.sin(i*Math.PI/4)),i)
  for (const id of species) {
    const make=()=>createSwimmer(id,42,{x:200,y:200},12)
    const free=make(), alert=make(), concealed=make(), headings=new Set(), gaits=new Set()
    let response=0
    for (let tick=1;tick<=540;tick++) {
      free.advance(tick,cruise,open)
      alert.advance(tick,exposed,open)
      concealed.advance(tick,exposed,(_a,_b,r)=>r>0)
      assert.deepEqual(concealed.read(),free.read(),'wall occludes the hook for '+id)
      const a=alert.read(),f=free.read()
      response+=a.x-f.x
      gaits.add(a.swim.gait)
      headings.add(f.swim.heading)
      assert.ok(f.swim.effort>0 && f.swim.effort<=1)
    }
    // Include animals turning around a moving rig as well as open-water patrol.
    for (const seed of [1,2,3,42]) {
      if (headings.size===8) break
      for (const radius of [28,75,300]) {
        const swimmer=createSwimmer(id,seed,{x:200,y:200},12)
        for (let tick=0;tick<620;tick++) {
          const angle=tick*.085
          swimmer.advance(tick,{x:200+radius*Math.cos(angle),y:200+radius*Math.sin(angle)},open)
          headings.add(swimmer.read().swim.heading)
        }
      }
    }
    assert.equal(headings.size,8,id+' swims in all eight compass directions')
    if (['ember-wisp','white-eel','wisp'].includes(id)) { assert.ok(response<0); assert.ok(gaits.has('flee')) }
    if (['mawspawn','gutfin','chain-eater','hollow-leviathan'].includes(id)) { assert.ok(response>0); assert.ok(gaits.has('rush')) }
    if (['shardback','ossuary-saint'].includes(id)) assert.deepEqual([...gaits],['brace'])
    if (id==='salt-witness') { assert.ok(response>0); assert.deepEqual([...gaits],['stalk']) }
  }
})

test('free swimming, school pulses and habitat clearance agree tick-for-tick on both render schedules',()=>{
  for (const order of ['expedition','ossuary-expedition','veil-leviathan']) {
    for (const seed of [0,42,267]) {
      const options={order,seed}, a=createExpeditionRun(options),b=createExpeditionRun(options)
      try {
        const region=regionForOrder(order,seed), start=a.snapshot()
        for(let i=1;i<=120;i++) {
          const state=a.advance(1000/30)
          b.advance(1000/60)
          assert.deepEqual(b.advance(1000/60),state)
          for(const target of state.targets) {
            assert.ok(tileSegmentClear(region.rows,region.tileSize,target,target,target.radius))
            if (target.id.includes('reliquary')) assert.deepEqual(target,start.targets.find(t=>t.id===target.id))
            else assert.ok(target.swim)
          }
          for (const jelly of state.school) assert.ok(jelly.swim && tileSegmentClear(region.rows,region.tileSize,jelly,jelly,7))
        }
        if (start.school.length) assert.notDeepEqual(start.school,a.snapshot().school)
      } finally {a.dispose();b.dispose()}
    }
  }
})

test('current patrols keep their bodies in navigable water and older trace versions keep their original snapshots',()=>{
  const inputs=[{tick:1,type:'steer',x:0,y:1},{tick:20,type:'steer',x:0,y:0}]
  for (const seed of [0,7,42,643,12104]) {
    const run=createDiveRun(seed,inputs,{},3,{layoutSeed:seed,capturedIds:[],integrity:100})
    try {
      for(let tick=0;tick<180;tick++) {
        for(const target of run.advance(1000/30).targets) assert.ok(target.swim && canOccupy(target,target.radius,false,seed))
      }
    } finally {run.dispose()}
  }
  const old=diveRecordings.find(f=>f.id==='verge-steer-and-haul-v2')
  const v2=createDiveRun(old.seed,old.commands,old.tuning,2)
  const region=createExpeditionRun({order:'mawspawn',seed:42},1)
  try {
    assert.equal(v2.advance(old.endTick*1000/30).targets[0].swim,undefined)
    assert.deepEqual(v2.events(),old.expectedEvents)
    const initial=region.snapshot()
    assert.deepEqual(region.advance(6000).targets,initial.targets)
    assert.equal(initial.targets[0].swim,undefined)
  } finally {v2.dispose();region.dispose()}
})
