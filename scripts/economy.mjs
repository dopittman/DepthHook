import { campaignStatus } from '../dist/expedition-profile.js'
import { frontierDrop } from '../dist/frontier-gear.js'
import { chartRules } from '../dist/chart-rules.js'
import { freshProfile, beginSurvey, discoverMooring, settleSurvey } from '../dist/contract.js'
import { lastMooringJob, startMooringJob, settleLinePull, offlineEstimate, eightHours } from '../dist/mooring-jobs.js'
import { createMasteredPull } from '../dist/mastered-line.js'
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
    const clear=state.phase==='hauled' && state.contact?.targetId==='gutfin'
    const reward=rollSurveyReward({seed,transactionId:'haul-'+seed,attemptId:'attempt-'+seed,species:'gutfin',targetId:'gutfin',first:false})
    const fitted=surveyRigTuning(starterRig,[reward.item],'standard')
    samples.push({encounter:'Verge Gutfin',mode,clear,miss:!state.contact||state.contact.targetId!=='gutfin',broken:state.phase==='broken',ticks:state.tick,wear:100-state.integrity,
      units:reward.materialCount,useful:fitted.reelSpeed>baseDiveRig.reelSpeed||fitted.hookPower>baseDiveRig.hookPower})
  } finally { run.dispose() }
}
for(const order of ['mawspawn','ossuary-saint','veil-leviathan']) for(const ride of [false,true]) for(const rig of buildPresets.slice(0,3))
for(const risk of ['standard','titanic']) for(let seed=1;seed<=8;seed++){
  const region=regionForOrder(order,seed), target=region.targets.find(t=>t.id===order || (order==='veil-leviathan' && t.id==='hollow-leviathan'))
  const tuning = surveyRigTuning(starterRig,[],'standard',rig.loadout)
  const run=createExpeditionRun({order,seed,tuning,...(risk!=='standard' && {chart:[risk]}),start:ride?region.mooring.id:'entry',mooringOpen:ride})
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
    const receipt = {id:'cohort-'+seed,order,seed,banked:s.banked}
    const payout = campaignStatus({rewards:[],campaign:{history:[receipt]}}).materials
    const part = frontierDrop(receipt,target.id)
    const fitted = surveyRigTuning(starterRig,[part],'standard',rig.loadout)
    const useful = fitted.hookPower>tuning.hookPower || fitted.reelSpeed>tuning.reelSpeed || Boolean(fitted.rules & ~tuning.rules)
    samples.push({encounter:region.name+' ('+rig.name+', '+risk+')',mode:ride?'Bell':'from entry',clear:s.phase==='hauled',
      broken:s.phase==='broken',miss:s.phase==='steering',ticks:s.tick,wear:100-s.integrity,
      units:Object.values(payout).reduce((a,b)=>a+b,0)+(risk==='standard'?0:chartRules[risk].amount),useful})
  } finally {run.dispose()}
}
const groups=Map.groupBy(samples,s=>s.encounter+' / '+s.mode)
console.table([...groups].map(([route,data])=>{
  const clears=data.filter(s=>s.clear), seconds=data.reduce((t,s)=>t+s.ticks/30,0)
  return {route,clears:clears.length+'/'+data.length,misses:data.filter(s=>s.miss).length,breaks:data.filter(s=>s.broken).length,usefulPerMinute:+(clears.filter(s=>s.useful).length*60/seconds).toFixed(2),meanSeconds:+(seconds/data.length).toFixed(1),meanWear:+(data.reduce((t,s)=>t+s.wear,0)/data.length).toFixed(2),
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

let mastered=freshProfile()
for(let i=0;i<5;i++){
  mastered=beginSurvey(mastered,42+i,undefined,'standard','town','quick')
  mastered=discoverMooring(mastered,mastered.survey.attemptId)
  mastered=settleSurvey(mastered,mastered.survey.attemptId,'hauled','wisp',100)
}
const limits={count:100,material:200,minutes:480},start=1800000000000
const queue=startMooringJob(mastered,'queue','wisp',{...limits,count:1},start)
const measured=createMasteredPull(lastMooringJob(queue))
try{
  for(let t=0;t<3000 && !measured.result();t++)measured.advance(start+t*tick)
  const result=measured.result()
  assert.equal(result?.outcome,'hauled')
  const end=start+Math.round(result.ticks*tick)
  const paid=settleLinePull(queue,'mooring-1',0,result,end)
  const watch=lastMooringJob(startMooringJob(paid,'offline','wisp',limits,end))
  const offline=offlineEstimate(watch,end+eightHours)
  console.log('Measured Wisp repeat '+(result.ticks/30).toFixed(1)+' s; offline '+offline.units+' filament, '+offline.xp+' XP per 8 hours; zero gear.')
}finally{measured.dispose()}
