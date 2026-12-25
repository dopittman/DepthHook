import { allOrders, hollowDepths, ossuary, veil } from '../dist/campaign-content.js'
import { gearAffixes, regionalParts, surveyBases, surveyUniques } from '../dist/build-gear.js'
import { allPassives, allPassiveBranches } from '../dist/passives.js'
import { frontierBases, frontierUniques } from '../dist/frontier-gear.js'
import { lamps, quarries, sets, tools } from '../dist/field-kit.js'
import { vergeOrders } from '../dist/verge-orders.js'
import { chartRules } from '../dist/chart-rules.js'

export function contentInventory() {
  const regions = [hollowDepths,ossuary,veil]
  const targets = new Set(regions.flatMap(r=>r.targets.map(t=>t.id)))
  function family(rows, name) {
    if (new Set(rows.map(row=>row.id)).size!==rows.length) throw Error('Duplicate '+name+' definition')
    return rows
  }
  for (const part of [...frontierBases,...frontierUniques]) {
    if(!targets.has(part.source)) throw Error('Part has no bankable source '+part.name)
  }
  for(const [id,order] of Object.entries(allOrders)) {
    if(order.targets.some(t=>!targets.has(t))) throw Error('Order has no bankable source '+id)
  }
  return {
    version:1,
    maps:[{id:'verge',name:'Fractured Verge',orders:Object.keys(vergeOrders)},...regions.map(r=>({
      id:r.id,name:r.name,mooring:r.mooring.name,targets:r.targets.map(t=>({id:t.id,name:t.name})),sealed:r.sealedGates,
    }))],
    orders:allOrders,modifiers:chartRules,
    bases:family([...surveyBases,...frontierBases],'base'),
    uniques:family([...surveyUniques,...regionalParts,...frontierUniques],'unique'),
    affixes:family(gearAffixes,'affix'),
    specializations:allPassiveBranches,passives:family(allPassives,'passive'),
    lanterns:lamps,secondUtilities:tools,namedQuarries:quarries,haulerSets:sets,
    verification:{
      encounters:['hollow-encounter.test.mjs','expedition-check.mjs'],
      loot:['expedition-profile.test.mjs','crafting.test.mjs','progression-check.mjs'],
      kits:['field-kit.test.mjs','kit-check.mjs'],
      endgame:['endgame.test.mjs','endgame-check.mjs'],
    },
  }
}
