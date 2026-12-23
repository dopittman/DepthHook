import assert from 'node:assert/strict'
import test from 'node:test'
import { applyItems, describeItem, rollReward, validateReward } from '../dist/rewards.js'
import { createRun } from '../dist/run.js'

function capture(seed, species = 'wisp', first = false) {
  return { transactionId: 'verge-1/specimen-1', attemptId: 'verge-1/attempt-1', seed, species, targetId: species + '-shallow', first }
}

test('first item adds pull speed to the existing rig and moves the latched target farther in one second', () => {
  const source = capture(42, 'wisp', true)
  const { item } = rollReward(source)
  assert.equal(item.id, source.transactionId + '/item-1')
  assert.deepEqual(item.provenance, { ...source, version: 1 })
  assert.equal(describeItem(item), '+2 reel speed')
  const rig = { species: 'wisp', reelSpeed: 6, tensionLoad: 19 }
  assert.deepEqual(applyItems(rig, [item]), { species: 'wisp', reelSpeed: 8, tensionLoad: 19 })
  assert.equal(rig.reelSpeed, 6)
  const commands = [{ type: 'cast', tick: 1, aim: { x: 180, y: 500 } }, { type: 'reel-start', tick: 13 }]
  function play(items) {
    const run = createRun(42, commands, applyItems({ species: 'wisp' }, items))
    return run.advance(42 * 1000 / 30)
  }
  const plain = play([])
  const equipped = play([item])
  assert.deepEqual(plain.contact, equipped.contact)
  assert.equal(plain.capture.distance - equipped.capture.distance, 2)
  assert.equal(plain.capture.tension, equipped.capture.tension)
})

test('version 1 drop table produces repeatable, legal rolls, species payouts and eligible unique substitutions', () => {
  const allMaterials = new Set()
  for (const species of ['wisp', 'gutfin', 'shardback', 'chain-eater']) {
    const bases = new Set()
    const counts = new Set()
    let uniqueCount = 0
    for (let seed = 0; seed < 256; seed++) {
      const source = capture(seed, species)
      const reward = rollReward(source)
      validateReward(JSON.parse(JSON.stringify(reward)), source)
      assert.deepEqual(rollReward(source), reward)
      assert.ok(reward.xp > 0 && reward.materialCount > 0)
      assert.equal(reward.bossTokens, species === 'chain-eater' ? 1 : 0)
      allMaterials.add(reward.material)
      const { item } = reward
      bases.add(item.baseId)
      counts.add(item.affixes.length)
      assert.equal(new Set(item.affixes.map(affix => affix.stat)).size, item.affixes.length)
      if (item.rarity === 'Unique') {
        uniqueCount++
        assert.equal(species, 'chain-eater')
        assert.deepEqual(applyItems({ species: 'wisp' }, [item]), { species: 'wisp' })
        assert.equal(applyItems({ species }, [item]).reliefRate, 36)
      }
    }
    assert.equal(bases.size, species === 'chain-eater' ? 4 : 3)
    assert.deepEqual([...counts].sort(), [0, 1, 2])
    if (species === 'chain-eater') assert.ok(uniqueCount > 0 && uniqueCount < 256)
  }
  assert.equal(allMaterials.size, 4)
})

test('stored reward validation checks provenance, bounds, compatible slots and conflicting families', () => {
  const source = capture(42, 'wisp', true)
  for (const alter of [
    reward => { reward.item.provenance.seed++ },
    reward => { reward.item.affixes[0].value = 999 },
    reward => { reward.item.slot = 'chain' },
    reward => { reward.item.affixes.push({ id: 'geared', stat: 'reelSpeed', value: 2 }) },
    reward => { reward.bossTokens++ },
  ]) {
    const reward = rollReward(source)
    alter(reward)
    assert.throws(() => validateReward(reward, source), /Invalid reward/)
  }
})

test('the v1 seeded cable preserves its recorded values across content changes', () => {
  const { item } = rollReward(capture(1))
  assert.equal(item.baseId, 'verge-cable')
  assert.equal(item.rarity, 'Magic')
  assert.deepEqual(item.affixes, [
    { id: 'braced', stat: 'safeTension', value: 3 },
    { id: 'vented', stat: 'reliefRate', value: 5 },
  ])
})
