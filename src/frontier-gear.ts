import type { AffixDefinition, BuildSlot, Part, SurveyStat } from './build-gear.js'
import type { ExpeditionTarget } from './campaign-content.js'
import type { CampaignRun } from './expedition-profile.js'
import type { FrontierItem } from './rewards.js'

interface SalvagePart extends Part { source: ExpeditionTarget }
function base(source: ExpeditionTarget, id: string, name: string, slot: BuildSlot, effects: Part['effects'], description: string): SalvagePart {
  return { source, id, name, slot, effects, description }
}
export const frontierBases = [
  base('reliquary','silver-bailer','Silver Bailer','winch',{reelSpeed:10,tensionLoad:1},'A silver-lined drum takes up loose line quickly.'),
  base('reliquary','coffer-clasp','Coffer Clasp','hook',{hookPower:3,steerSpeed:-3},'Broad jaws hold tight to fragile caskets.'),
  base('bell-jellies','school-wire','School Wire','chain',{reach:70,reliefRate:2},'Fine nursery wire reaches around a school.'),
  base('bell-jellies','choir-eye','Choir Eye','relic',{steerSpeed:8,safeTension:-2},'A bell of jelly glass sharpens steering.'),
  base('mawspawn','mantle-spur','Mantle Spur','hook',{penetration:2,hookPower:2},'The hardened mantle point cuts armor.'),
  base('mawspawn','brood-spool','Brood Spool','winch',{reelSpeed:12,escapeSpeed:2},'A fast drum slips back when released.'),
  base('cursed-reliquary','funeral-cord','Funeral Cord','chain',{reach:90,safeTension:-3},'A long burial cord hums under strain.'),
  base('cursed-reliquary','censor-drum','Censer Drum','winch',{reliefRate:6,reelSpeed:-4},'The weighted bronze drum vents strain.'),
  base('salt-witness','oath-stone','Oath Stone','relic',{safeTension:5,steerSpeed:-3},'A salt oath steadies the chain.'),
  base('salt-witness','witness-crook','Witness Crook','hook',{hookPower:2,steerSpeed:6},'A light crook follows a fleeing catch.'),
  base('ossuary-saint','choir-shackle','Choir Shackle','chain',{wearCoefficient:-.12,reach:45},'Bone rings protect the loaded chain.'),
  base('ossuary-saint','cantor-coil','Cantor Coil','core',{utilityCooldownReduction:18,reliefRate:4},'A resonant stabilizer coils under load.'),
  base('hollow-leviathan','pale-siphon','Pale Siphon','core',{utilityCooldownReduction:24,safeTension:3},'An organ of the Deep steadies utility recovery.'),
  base('hollow-leviathan','deep-counterweight','Deep Counterweight','relic',{hookPower:5,steerSpeed:-5},'A counterweight from the far end of the chain.'),
]
frontierBases.find(p=>p.id==='cantor-coil')!.build = 1
frontierBases.find(p=>p.id==='pale-siphon')!.build = 2

// The two families use different rolls and tradeoffs for the same slot.
const affixSpecs: [string, BuildSlot, SurveyStat, number, number, number][] = [
  ['clasped','hook','hookPower',2,5,1], ['awl-ground','hook','penetration',1,2,1],
  ['feathered','hook','steerSpeed',4,10,1], ['lead-tipped','hook','safeTension',1,4,1],
  ['counterbarbed','hook','escapeSpeed',1,2,-1], ['ratcheted','hook','reelSpeed',2,6,1],
  ['long-link','chain','reach',20,55,1], ['silver-braided','chain','wearCoefficient',2,8,-.01],
  ['dry-wound','chain','reliefRate',3,7,1], ['anchored','chain','safeTension',2,5,1],
  ['sealed-link','chain','tensionLoad',1,3,-1], ['hollow-link','chain','steerSpeed',2,6,1],
  ['grooved','winch','reelSpeed',3,9,1], ['self-braking','winch','escapeSpeed',1,3,-1],
  ['double-drum','winch','reach',20,45,1], ['frictionless','winch','tensionLoad',1,3,-1],
  ['vent-port','winch','reliefRate',2,5,1], ['safety-dog','winch','safeTension',2,4,1],
  ['charged','core','utilityCooldownReduction',4,12,1], ['rectified','core','reliefRate',2,5,1],
  ['insulated','core','safeTension',2,4,1], ['pulsating','core','hookPower',1,4,1],
  ['conductive','core','reelSpeed',3,6,1], ['floating','core','steerSpeed',3,7,1],
  ['inscribed','relic','reach',25,60,1], ['consecrated','relic','bossReliefBonus',3,9,1],
  ['salt-bound','relic','wearCoefficient',2,5,-.01], ['watchful','relic','safeTension',2,4,1],
  ['resounding','relic','utilityCooldownReduction',3,10,1], ['leeched','relic','reliefRate',1,4,1],
]
export const frontierAffixes: AffixDefinition[] = affixSpecs.map(([id,slot,stat,min,max,scale]) => ({id,slots:[slot],stat,min,max,scale}))

export function frontierDrop(run: CampaignRun, target: ExpeditionTarget): FrontierItem {
  let state = run.seed
  for (const c of target) state = Math.imul(state ^ c.charCodeAt(0),16777619)
  function pick(limit: number) {
    state = (Math.imul(state,1664525) + 1013904223) >>> 0
    return Math.floor(state / 4294967296 * limit)
  }
  const pool = frontierBases.filter(p => p.source === target)
  let part = pool[pick(pool.length)]
  const rolls = frontierAffixes.filter(a => a.slots.includes(part.slot))
  const affix = rolls[pick(rolls.length)]
  const id = run.id + '/' + target
  const value = affix.min+pick(affix.max-affix.min+1)
  const patterns = frontierUniques.filter(p=>p.source===target)
  if (patterns.length && pick(100)<10) part=patterns[pick(patterns.length)]
  return { id: id + '/fitting', name:part.name, baseId:part.id, slot:part.slot, rarity:part.rule?'Unique':'Magic',
    affixes:part.rule?[]:[{id:affix.id,stat:affix.stat,value}],
    provenance:{version:3, targetId:target, seed:run.seed, transactionId:id, attemptId:run.id} }
}

type BossId = 'mawspawn' | 'ossuary-saint' | 'hollow-leviathan'
export const patternSources: BossId[] = ['mawspawn','ossuary-saint','hollow-leviathan']
function trophy(source:BossId,id:string,name:string,slot:BuildSlot,rule:number,effects:Part['effects'],description:string):SalvagePart {
  return {...base(source,id,name,slot,effects,description),rule}
}
export const frontierUniques = [
  trophy('mawspawn','brood-fang','Brood Fang','hook',1,{hookPower:4,reach:-25},'Its short bite tears at heavy catches.'),
  trophy('mawspawn','mantle-drum','Mantle Drum','winch',2,{safeTension:-4,reelSpeed:9},'The drum bites harder when overloaded.'),
  trophy('mawspawn','graft-link','Graft Link','chain',4,{wearCoefficient:-.07,reliefRate:-3},'A plated latch stitches damaged links.'),
  trophy('mawspawn','spawn-heart','Last Brood Heart','core',8,{steerSpeed:-4,hookPower:4},'A living heart absorbs one fatal blow.'),
  trophy('mawspawn','hatchling-shell','Hatchling Shell','relic',16,{safeTension:4,escapeSpeed:1},'Releasing through an attack sheds strain.'),
  trophy('ossuary-saint','mourner-claw','Mourner’s Claw','hook',5,{steerSpeed:-8},'Heavy catches take more damage. Armor latches mend the line.'),
  trophy('ossuary-saint','vigil-chain','Long Vigil','chain',20,{reach:65,tensionLoad:2},'Armor repairs the long chain. Timed releases vent strain.'),
  trophy('ossuary-saint','bell-hammer','Bell Hammer','winch',3,{reelSpeed:-5},'The slow drum crushes heavy catches under high tension.'),
  trophy('ossuary-saint','cantor-heart','Cantor’s Heart','core',24,{utilityCooldownReduction:8},'Survives a fatal hit and answers a release during an attack.'),
  trophy('ossuary-saint','saint-tally','Saint’s Tally','relic',6,{safeTension:-5},'Armor repairs the line and overload increases damage.'),
  trophy('hollow-leviathan','end-hook','Hook at the End','hook',9,{hookPower:3,steerSpeed:-8},'Tears at heavy prey and survives one lethal hit.'),
  trophy('hollow-leviathan','pale-spine','Pale Spine','chain',12,{reach:60,reliefRate:-4},'Armor repairs the chain. The final link survives a fatal blow.'),
  trophy('hollow-leviathan','wake-wheel','Wake Wheel','winch',18,{reelSpeed:8,safeTension:-5},'Overload drives the drum. A timed release vents the wake.'),
  trophy('hollow-leviathan','drowned-star','Drowned Star','core',17,{hookPower:2,wearCoefficient:.05},'Heavy prey takes more damage. A timely release eases strain.'),
  trophy('hollow-leviathan','last-sounding','Last Sounding','relic',10,{safeTension:-5,reach:25},'Overloading deals more damage. The anchor catches one fatal blow.'),
]
export interface PatternReceipt { baseId:string, afterRuns:number, afterHauls:number }
export const patternPrice = 12
export function patternItem(part:SalvagePart, receipt:PatternReceipt):FrontierItem {
  const id='pattern/'+part.id
  return {id,baseId:part.id,name:part.name,slot:part.slot,rarity:'Unique',affixes:[],
    provenance:{version:3,targetId:part.source,transactionId:id,attemptId:'forge-'+receipt.afterRuns,seed:0}}
}
