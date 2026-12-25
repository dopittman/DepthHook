import assert from 'node:assert/strict'
import { createDiveRun, baseDiveRig } from '../dist/dive.js'
import { diveRecordings } from '../dist/dive-fixture.js'
import { assistDecision } from '../dist/haul-assist.js'
import { rollSurveyReward } from '../dist/rewards.js'
import { surveyRigTuning } from '../dist/dive-rig.js'
import { starterRig } from '../dist/practice.js'
import { buildPresets, surveyUniques } from '../dist/build-gear.js'
import { uniquePrice } from '../dist/token-exchange.js'
import { createExpeditionRun } from '../dist/hollow-encounter.js'
import { regionForOrder } from '../dist/campaign-content.js'
import { tileGuidePath } from '../dist/cavern.js'

const tick = 1000/30
const west = diveRecordings.find(r=>r.id==='verge-left-fork-v2')
const samples = []
for (const mode of ['manual','assisted']) for (let seed=0;seed<32;seed++) {
  const run=createDiveRun(seed,west.commands)
  try {
    let state=run.advance(west.endTick*tick)
    while (state.tick<3000 && ['latched','reeling'].includes(state.phase)) {
      const pulling=state.phase==='reeling'
      const hold=state.threat?.stage!=='active' && state.capture.tension<(pulling?94:35)
      const cmd=mode==='assisted'?assistDecision(state,baseDiveRig.safeTension).command:
        hold!==pulling?(hold?'reel-start':'reel-stop'):undefined
      if(cmd) run.enqueue({tick:state.tick+1,type:cmd})
      state=run.advance(tick)
    }
    samples.push({encounter:'Verge Gutfin',mode,clear:state.phase==='hauled',ticks:state.tick,wear:100-state.integrity,units:2})
  } finally { run.dispose() }
}
for(const order of ['mawspawn','ossuary-saint','veil-leviathan']) for(const ride of [false,true]) for(let seed=1;seed<=8;seed++){
  const region=regionForOrder(order,seed), target=region.targets.find(t=>t.id===order || (order==='veil-leviathan' && t.id==='hollow-leviathan'))
  const rig = order === 'mawspawn' ? buildPresets[0] : order === 'ossuary-saint' ? buildPresets[1] : buildPresets[2]
  const tuning = surveyRigTuning(starterRig,[],'standard',rig.loadout)
  const run=createExpeditionRun({order,seed,tuning,start:ride?region.mooring.id:'entry',mooringOpen:ride})
  try {
    let s=run.snapshot(), point=0
    const approach = order === 'ossuary-saint' ? {x:target.x,y:target.y+target.radius+12} : target
    const path=tileGuidePath(region.rows,region.tileSize,s.hook,approach)
    function send(type){run.enqueue({type,tick:s.tick+1})}
    while (s.tick<9500 && ['steering','latched','reeling'].includes(s.phase)) {
      if(s.armor?.eligible) send('pry')
      if(s.phase==='steering'){
        const to=path[point]??approach
        const dx=to.x-s.hook.x,dy=to.y-s.hook.y,d=Math.hypot(dx,dy)
        if(d<10) point++
        run.enqueue({type:'steer',tick:s.tick+1,x:dx/Math.max(20,d),y:dy/Math.max(20,d)})
      } else {
        if(s.cue.startsWith('Brood') && s.tension<55) send('utility')
        const hold=!s.cue.startsWith('Lunge!') && s.tension<(s.phase==='reeling'?68:20)
        if(hold!==(s.phase==='reeling')) send(hold?'reel-start':'reel-stop')
      }
      s=run.advance(tick)
    }
    samples.push({encounter:region.name+' ('+rig.name+')',mode:ride?'Bell':'from entry',clear:s.phase==='hauled',ticks:s.tick,wear:100-s.integrity,units:order==='veil-leviathan'?6:4})
  } finally {run.dispose()}
}
const groups=Map.groupBy(samples,s=>s.encounter+' / '+s.mode)
console.table([...groups].map(([route,data])=>{
  const clears=data.filter(s=>s.clear), seconds=data.reduce((t,s)=>t+s.ticks/30,0)
  return {route,clears:clears.length+'/'+data.length,meanSeconds:+(seconds/data.length).toFixed(1),meanWear:+(data.reduce((t,s)=>t+s.wear,0)/data.length).toFixed(2),
    materialsPerMinute:+(clears.reduce((t,s)=>t+s.units,0)*60/seconds).toFixed(2)}
}))
const distribution=[]
for(let cohort=0;cohort<512;cohort++){
  let clears=0
  while(clears<2000){
    clears++
    const reward=rollSurveyReward({seed:cohort*2000+clears,attemptId:'hunt-'+clears,transactionId:'haul-'+clears,species:'chain-eater',targetId:'chain-eater',first:false})
    if(reward.item.baseId===surveyUniques[0].id) break
  }
  distribution.push(clears)
}
distribution.sort((a,b)=>a-b)
assert.ok(distribution.at(-1)<2000)
console.log('Pinned '+surveyUniques[0].name+' over 512 cohorts, natural median '+distribution[256]+', p90 '+distribution[460]+', guaranteed choice '+uniquePrice+' boss clears.')
