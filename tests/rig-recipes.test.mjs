import test from 'node:test'
import assert from 'node:assert/strict'
import { freshProfile, decodeProfile, beginSurvey } from '../dist/contract.js'
import { rememberRig, recallRig } from '../dist/rig-recipes.js'
import { buildPresets } from '../dist/build-gear.js'

test('saved rigs survive reload, refit base parts, and refuse changes during a dive', () => {
  const original = {...freshProfile(),buildLoadout:buildPresets[1].loadout}
  const stored = rememberRig(original,'Deep route')
  const changed = {...decodeProfile(structuredClone(stored)),buildLoadout:buildPresets[0].loadout}
  assert.deepEqual(recallRig(changed,'Deep route').buildLoadout,original.buildLoadout)
  assert.deepEqual(rememberRig(changed,'Deep route').rigRecipes.map(r=>r.parts),[changed.buildLoadout])
  assert.throws(()=>rememberRig(original,'   '))
  assert.throws(()=>recallRig(beginSurvey(stored,20),'Deep route'))
  const forged = structuredClone(stored)
  forged.rigRecipes[0].items.core = 'unearned'
  assert.throws(()=>decodeProfile(forged))
})
