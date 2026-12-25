import assert from 'node:assert/strict'
import test from 'node:test'
import { hollowDepths, hollowOrders, hollowRegionFor, regionForOrder, expeditionComplete } from '../dist/campaign-content.js'
import { tileGuidePath, tileSegmentClear } from '../dist/cavern.js'
import { extendRouteIn } from '../dist/dive-route.js'
import { createExpeditionRun } from '../dist/hollow-encounter.js'

const dt = 1000 / 30
function pilot(options) {
  const run = createExpeditionRun(options)
  let state = run.snapshot()
  function press(type) { run.enqueue({ tick: state.tick + 1, type }) }
  function tick(axis) {
    if (axis) run.enqueue({ tick: state.tick + 1, type: 'steer', ...axis })
    state = run.advance(dt)
  }
  function swim(x, y, done, carrying = false) {
    for (let i = 0; i < 800; i++) {
      if ((!carrying && state.phase !== 'steering') || done?.(state)) return
      const dx = x - state.hook.x, dy = y - state.hook.y, d = Math.hypot(dx, dy)
      if (!done && d < 10) return
      tick({ x: dx / Math.max(20, d), y: dy / Math.max(20, d) })
    }
    assert.fail('Could not reach ' + JSON.stringify({ x, y, state }))
  }
  function dock() {
    swim(408, 216); swim(600, 264); swim(600, 312)
    assert.ok(state.mooringOpen)
    press('dock'); tick()
    assert.equal(state.bank, 'rib-landing')
  }
  function approach(id) {
    if (id === 'reliquary') {
      swim(408, 216); swim(216, 264, s => s.contact)
    } else if (id === 'bell-jellies') {
      swim(504, 312); swim(504, 504)
      swim(706, 504, s => s.cue.includes('school is penned'))
      const school = state.targets.find(t => t.id === 'bell-jellies')
      swim(school.x, school.y, s => s.contact)
    } else {
      swim(600, 504); swim(360, 504); swim(360, 745); swim(408, 792, s => s.contact)
    }
    assert.equal(state.contact, id)
    assert.equal(state.phase, 'latched')
  }
  function haul(shock = false) {
    for (let i = 0; i < 9000 && (state.phase === 'latched' || state.phase === 'reeling'); i++) {
      const lunge = state.cue.startsWith('Lunge!')
      if (state.armor?.eligible) press('pry')
      if (lunge && shock) press('utility')
      const hold = (!lunge || shock) && !state.cue.startsWith('The curse') && state.tension < (state.phase === 'reeling' ? 68 : 20)
      if (hold !== (state.phase === 'reeling')) press(hold ? 'reel-start' : 'reel-stop')
      if (state.cue.startsWith('Brood') && state.tension < 55) press('utility')
      tick()
    }
  }
  return { run, press, tick, swim, dock, approach, haul, state: () => state }
}

function replay(options, original, fps) {
  const run = createExpeditionRun(options)
  try {
    for (const cmd of original.commands()) run.enqueue(cmd)
    const end = original.snapshot()
    for (let frame = 0; frame < end.tick * fps / 30; frame++) run.advance(1000 / fps)
    assert.deepEqual(run.snapshot(), end)
    assert.deepEqual(run.events(), original.events())
  } finally { run.dispose() }
}

test('eight connected Hollow layouts have fixed moorings, endpoints and a reachable school pocket on an 80 m starter chain', () => {
  const maps = new Set()
  for (let seed = 0; seed < 40; seed++) {
    const region = hollowRegionFor(seed)
    const { rows, tileSize, entry, mooring, targets, pocket } = region
    if (maps.has(rows.join(''))) continue
    maps.add(rows.join(''))
    const visible = (a, b) => tileSegmentClear(rows, tileSize, a, b, 5)
    const point = p => ({ x: p.x, y: p.y })
    for (const [origin, destination] of [[entry, mooring], [entry, targets[0]], [mooring, targets[1]], [mooring, pocket], [mooring, targets[2]]]) {
      let route = { points: [point(origin)], length: 0 }
      const path = tileGuidePath(rows, tileSize, origin, point(destination))
      for (const p of path) {
        const extended = extendRouteIn(route, p, 800, visible)
        assert.ok(!extended.atReach)
        route = extended.route
      }
      assert.deepEqual(route.points.at(-1), point(destination))
    }
    for (const [row, cells] of rows.entries()) {
      for (const [col, cell] of [...cells].entries()) {
        if (cell === '.') assert.ok(tileGuidePath(rows, tileSize, entry, { x: (col + .5) * tileSize, y: (row + .5) * tileSize }).length)
      }
    }
  }
  assert.equal(maps.size, 8)
  assert.deepEqual(hollowRegionFor(42), hollowDepths)
  assert.equal(hollowOrders.expedition.targets.length, 3)
})

test('a complete expedition banks the intact reliquary, fences a school, then subdues Mawspawn with relief and a brood clear', () => {
  const options = { seed: 42, order: 'expedition' }
  const p = pilot(options)
  try {
    p.approach('reliquary'); p.haul()
    assert.equal(p.state().phase, 'banked')
    assert.equal(p.state().cargoIntegrity, 100)
    p.press('continue'); p.tick()
    p.dock()
    p.approach('bell-jellies'); p.haul()
    assert.equal(p.state().phase, 'banked')
    p.press('continue'); p.tick()
    p.approach('mawspawn'); p.haul()
    assert.equal(p.state().phase, 'hauled')
    assert.deepEqual(p.state().banked, ['reliquary', 'bell-jellies', 'mawspawn'])
    const events = p.run.events()
    assert.deepEqual(events.filter(e => e.type === 'banked').map(e => e.targetId), p.state().banked)
    assert.ok(events.some(e => e.type === 'school-penned') && events.some(e => e.type === 'brood-cleared'))
    const warning = events.find(e => e.type === 'lunge-warned')
    assert.equal(events.find(e => e.type === 'mantle-stunned').tick, warning.tick + 45)
    for (const fps of [30, 60]) replay(options, p.run, fps)
  } finally { p.run.dispose() }
})

test('checkpoint starts, eligibility, abort and input validation preserve earlier banks', () => {
  assert.throws(() => createExpeditionRun({ order: 'carry', seed: 0, start: 'rib-landing' }))
  assert.throws(() => createExpeditionRun({ order: 'herd', seed: 0, banked: ['mawspawn'] }))
  const options = { order: 'expedition', seed: 42, banked: ['reliquary'], mooringOpen: true, start: 'rib-landing', integrity: 76 }
  const p = pilot(options)
  try {
    assert.equal(p.state().hook.x, hollowDepths.mooring.x)
    assert.ok(!p.state().targets.some(t => t.id === 'reliquary'))
    assert.throws(() => p.run.enqueue({ type: 'steer', tick: 1, x: NaN, y: 0 }))
    assert.throws(() => p.run.enqueue({ type: 'reel-start', tick: 0 }))
    p.press('reel-start'); p.tick()
    assert.equal(p.state().phase, 'steering')
    p.press('abort'); p.tick()
    assert.equal(p.state().phase, 'aborted')
    assert.deepEqual(p.state().banked, options.banked)
    assert.deepEqual(p.run.events().map(e => e.type), ['aborted'])
    replay(options, p.run, 60)
  } finally { p.run.dispose() }
})

test('fragile cargo scrapes on the return sweep; releasing and steering it wide saves the haul', () => {
  for (const rescueCargo of [false, true]) {
    const options = { order: 'carry', seed: 42, start: 'rib-landing', mooringOpen: true }
    const p = pilot(options)
    try {
      p.swim(600, 504); p.swim(216, 504); p.swim(216, 264, s => s.contact)
      p.press('reel-start')
      for (let tick = 0; tick < 200 && !p.state().cue.startsWith('Cargo scraping!'); tick++) p.tick()
      assert.ok(p.state().cargoIntegrity < 100 && p.state().cargoIntegrity > 0)
      if (rescueCargo) {
        p.press('reel-stop'); p.tick()
        for (const [x, y] of [[216, 504], [600, 504], [600, 335]]) {
          for (let i = 0; i < 360; i++) {
            const tip = p.state().hook, dx = x - tip.x, dy = y - tip.y, d = Math.hypot(dx, dy)
            if (d < 8) break
            p.tick({ x: dx / Math.max(20, d), y: dy / Math.max(20, d) })
          }
        }
        p.haul()
        assert.equal(p.state().phase, 'hauled')
      } else {
        for (let i = 0; i < 360 && p.state().phase !== 'broken'; i++) p.tick()
        assert.equal(p.state().phase, 'broken')
        assert.deepEqual(p.state().banked, [])
      }
      replay(options, p.run, 60)
    } finally { p.run.dispose() }
  }
})

test('each Ossuary and Veil layout connects the relay to its encounters within starter reach', () => {
  for (const order of ['ossuary-expedition','veil-leviathan']) {
    const regions = new Set()
    for (let seed = 0; seed < 24; seed++) {
      const region = regionForOrder(order,seed)
      if (regions.has(region)) continue
      regions.add(region)
      const visible = (a,b) => tileSegmentClear(region.rows,region.tileSize,a,b)
      for (const destination of [region.mooring,...region.targets]) {
        const start = destination === region.mooring ? region.entry : region.mooring
        const at = {x:destination.x,y:destination.y}
        let route = {points:[start],length:0}
        for (const waypoint of tileGuidePath(region.rows,region.tileSize,start,at)) {
          const result = extendRouteIn(route,waypoint,800,visible)
          assert.ok(!result.atReach)
          route = result.route
        }
        assert.deepEqual(route.points.at(-1),at)
      }
    }
    assert.equal(regions.size,4)
  }
  assert.equal(hollowDepths.sealedGates.length + regionForOrder('ossuary-saint').sealedGates.length,2)
})

function meetWitness(p) {
  p.swim(216,172); p.swim(216,360)
  p.press('dock'); p.tick()
  p.swim(264,456,s => s.bargain === 'offered')
  assert.equal(p.state().bargain,'offered')
}

test('free, trade and haul resolve the speaking hook separately; only a physical haul banks a body', () => {
  for (const choice of ['free','trade','haul']) {
    const options = {seed:42,order:'ossuary-bargain'}
    const p = pilot(options)
    try {
      p.press(choice); p.tick()
      assert.equal(p.state().bargain,undefined)
      meetWitness(p)
      p.press('reel-start'); p.tick()
      assert.equal(p.state().phase,'latched')
      p.press(choice); p.tick()
      if (choice === 'haul') p.haul()
      assert.equal(p.state().phase,'hauled')
      assert.equal(p.state().bargain,choice)
      assert.deepEqual(p.state().banked, choice === 'haul' ? ['salt-witness'] : [])
      assert.ok(expeditionComplete(options.order,p.state().banked,choice))
      const event = p.run.events().find(e => choice === 'haul' ? e.type === 'banked' : e.type === 'bargain-resolved' && e.choice === choice)
      assert.equal(event.targetId,'salt-witness')
      for (const fps of [30,60]) replay(options,p.run,fps)
    } finally { p.run.dispose() }
  }
})

test('the Ossuary procession carries cursed silver, records a trade and pries the Saint through recurring armor windows', () => {
  const options = {seed:42,order:'ossuary-expedition'}
  const p = pilot(options)
  try {
    p.swim(192,172); p.swim(552,172); p.swim(552,216,s => s.contact === 'cursed-reliquary')
    for (let i=0;i<120;i++) p.tick()
    assert.match(p.state().cue,/curse flares/)
    p.press('reel-start')
    for (let i=0;i<190 && !p.state().cue.startsWith('Cargo scraping!');i++) p.tick()
    assert.match(p.state().cue,/Cargo scraping/)
    p.press('reel-stop'); p.tick()
    for (const [x,y] of [[320,180],[180,180],[168,85]]) p.swim(x,y,undefined,true)
    p.haul()
    assert.equal(p.state().phase,'banked')
    p.press('continue'); p.tick()
    meetWitness(p); p.press('trade'); p.tick()
    assert.deepEqual(p.state().banked,['cursed-reliquary'])
    p.press('continue'); p.tick()
    p.swim(216,417); p.swim(504,444); p.swim(504,620); p.swim(408,770)
    for (let i=0;i<300 && !p.state().contact;i++) {
      if (p.state().armor?.eligible) p.press('pry')
      p.tick({x:0,y:0})
    }
    assert.equal(p.state().contact,'ossuary-saint')
    p.haul()
    assert.equal(p.state().phase,'hauled')
    assert.deepEqual(p.state().banked,['cursed-reliquary','ossuary-saint'])
    assert.ok(p.run.events().some(e=>e.type==='armor-restored'))
    assert.ok(p.run.events().some(e=>e.type==='brood-cleared'))
    for (const fps of [30,60]) replay(options,p.run,fps)
  } finally { p.run.dispose() }
})

test('a heavy rig and a shock rig each clear the three-stage Leviathan and its shades at both frame rates', () => {
  for (const build of [1,2]) {
    const options = {seed:42,order:'veil-leviathan',tuning:{build,hookPower:build===1?20:16}}
    const p = pilot(options)
    try {
      p.swim(360,168); p.swim(216,168); p.swim(216,312)
      p.press('dock'); p.tick()
      p.swim(216,408); p.swim(360,456); p.swim(360,729); p.swim(408,792,s=>s.contact)
      p.haul(build===2)
      assert.equal(p.state().phase,'hauled')
      assert.equal(p.state().bossPhase,3)
      assert.equal(p.run.events().filter(e=>e.type==='phase-changed').length,2)
      assert.deepEqual(p.state().banked,['hollow-leviathan'])
      assert.ok(p.run.events().some(e=>e.type==='brood-spawned'))
      for (const fps of [30,60]) replay(options,p.run,fps)
    } finally { p.run.dispose() }
  }
})
test('the five compatible anomalies change the live return and replay with their exact seeded pool',()=>{
  const times={}
  for(const [order,target,chart] of [
    ['herd','bell-jellies',['migration']],['mawspawn','mawspawn',['titanic']],
    ['carry','reliquary',['hoard']],['carry','reliquary',['brittle']],['carry','reliquary',['restless']],['carry','reliquary',undefined]
  ]){
    const options={seed:42,order,chart,...(chart?.includes('brittle') && {tuning:{tensionLoad:85}})}
    const p=pilot(options)
    try {
      if(order!=='carry') p.dock()
      p.approach(target)
      if(chart?.includes('hoard')) assert.equal(p.state().resistance,30)
      if(chart?.includes('restless')) {
        const start=p.state().tick
        while(p.state().tick<start+148)p.tick()
        assert.match(p.state().cue,/Surge rising/)
        p.press('reel-start')
        while(p.state().tick<start+179)p.tick()
        assert.ok(p.state().integrity<=95)
      }
      if(chart?.includes('brittle')){
        p.press('reel-start')
        p.tick()
        for(let t=0;t<300 && p.state().phase==='reeling' && p.state().cargoIntegrity===100;t++) p.tick()
        assert.ok(p.state().cargoIntegrity<100)
        assert.ok(p.state().tension>48)
      }
      p.haul()
      assert.equal(p.state().phase,'hauled',JSON.stringify({chart,pos:p.state().hook,phase:p.state().phase}))
      times[chart?.[0]??'ordinary']=p.state().tick
      for (const fps of [30,60]) replay(options,p.run,fps)
    } finally {p.run.dispose()}
  }
  assert.ok(times.hoard>times.ordinary)
})
