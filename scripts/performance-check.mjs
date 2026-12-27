import assert from 'node:assert/strict'
import os from 'node:os'
import { chromium } from 'playwright'
import { serve } from './serve.mjs'
import { cavernRows, guidePath, verge, vergeMooring } from '../dist/cavern.js'
import { between, distance, extendRoute } from '../dist/dive-route.js'
import { createDiveRun } from '../dist/dive.js'
import { diveRecordings } from '../dist/dive-fixture.js'
import { createDiveChain } from '../dist/underwater.js'
import { beginSurvey, freshProfile, settleSurvey, validateProfile } from '../dist/contract.js'

const asPoint = ({ x, y }) => ({ x, y })
function worstRoute() {
  const maps = new Set()
  let chosen, mostPins = 0
  for (let seed = 0; maps.size < 256 && seed < 8192; seed++) {
    const key = cavernRows(seed).join('')
    if (maps.has(key)) continue
    maps.add(key)
    for (const origin of [verge.origin, vergeMooring]) {
      const goal = asPoint(verge.creatures.at(-1)), reach = origin === vergeMooring ? 800 : 1500
      let route = { points: [asPoint(origin)], length: 0 }
      for (const p of guidePath(origin, goal, false, seed)) {
        while (distance(route.points.at(-1), p) > 1e-6) {
          const from = route.points.at(-1), end = between(from, p, Math.min(1, 6 / distance(from, p)))
          const next = extendRoute(route, end, reach, false, seed)
          assert.ok(!next.atReach)
          route = next.route
        }
      }
      mostPins = Math.max(mostPins, route.points.length)
      if (!chosen || route.length > chosen.route.length) chosen = { seed, route, reach }
    }
  }
  assert.equal(maps.size, 256)
  assert.ok(mostPins <= 24)
  const cap = extendRoute({ points: [verge.origin], length: 0 }, { x: 408, y: 140 }, 24, false, 42)
  assert.ok(cap.atReach)
  assert.ok(cap.route.length <= 24.000001)
  return { ...chosen, mostPins }
}
function spectralFight() {
  const recording = diveRecordings.find(r => r.id === 'verge-left-fork-v2')
  const run = createDiveRun(42, [...recording.commands, { tick: 98, type: 'utility' }, { tick: 99, type: 'reel-start' }], { build: 3 }, 2,
    { integrity: 100, capturedIds: [], lantern: { fuel: 100, dimmed: true, serviceUsed: false }, chaseItems: { jaw: true, grateOpen: false, eel: 'unseen', candle: false }, encounters: true })
  try {
    const s = run.advance(1000 / 30 * 99)
    assert.ok(s.utility.echoTargetId)
    return { snapshot: s, events: run.events().length }
  } finally { run.dispose() }
}
function parity() {
  for (let i = 0; i < 40; i++) {
    const tuning = { build: i % 4, tensionLoad: 8 + i % 15, reelSpeed: 75 + i, hookPower: 10 + i % 18, penetration: 1 + i % 3, reach: 800 + i * 5 }
    const seed = (Math.imul(i + 1, 2654435761) >>> 0)
    const commands = [{ tick: 1, type: 'steer', x: 0, y: 1 }, { tick: 25, type: 'steer', x: i % 2 ? 1 : -1, y: .18 }, { tick: 60, type: 'steer', x: 0, y: 1 }, { tick: 95, type: 'reel-start' }, { tick: 126, type: 'utility' }]
    const checkpoint = { integrity: 100, capturedIds: [], layoutSeed: seed }
    function runAt(fps) {
      const run = createDiveRun(seed, commands, tuning, 2, checkpoint)
      try {
        let s
        for (let frame = 0; frame < 6 * fps; frame++)s = run.advance(1000 / fps)
        assert.ok(s.length <= s.reach + .000001 && Number.isFinite(s.integrity))
        return { s, events: run.events() }
      } finally { run.dispose() }
    }
    assert.deepEqual(runAt(30), runAt(60))
  }
}
const worst = worstRoute(), spectral = spectralFight()
const long = {
  ...spectral.snapshot, phase: 'steering', tick: 1, layoutSeed: worst.seed, route: worst.route.points, length: worst.route.length,
  reach: worst.reach, hook: worst.route.points.at(-1), contact: null, capture: null, utility: undefined
}
const longChain = createDiveChain().advance(long, false)
assert.ok(longChain.chain.length <= 96)
parity()
let stash = freshProfile()
for (let i = 0; i < 240; i++) {
  stash = beginSurvey(stash, 1000 + i, undefined, 'standard', 'town', 'quick')
  stash = settleSurvey(stash, stash.survey.attemptId, 'hauled', 'wisp', 100)
}
validateProfile(stash)
const server = await serve(), base = 'http://127.0.0.1:' + server.address().port
let browser
try {
  const metal=process.env.GRAVEHOOK_METAL==='1'
  browser = await chromium.launch({ channel:metal?'chrome':undefined, headless:!metal,
    args: [metal?'--use-angle=metal':'--enable-unsafe-swiftshader','--enable-precise-memory-info'] })
  console.log((metal?'Metal Chrome ':'Headless Chromium ') + browser.version() + ' · ' + os.platform() + '/' + os.arch() + ' · ' + os.cpus()[0].model + ' · 256 map combinations · 40 seeded rig pairs at 30/60 fps')
  console.log('Longest charted route ' + (worst.route.length / 10).toFixed(1) + ' m (seed ' + worst.seed + '), ' + worst.mostPins +
    ' maximum route points, ' + longChain.chain.length + ' rendered long-chain points, ' + spectral.snapshot.targets.length +
    ' concurrent targets and ' + spectral.events + ' events through spectral echo latch.')
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport, deviceScaleFactor:viewport.width<500?2:1, hasTouch: viewport.width < 500 })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Performance.enable')
    await page.route('**/budget-cavern.html*', route => route.fulfill({
      contentType: 'text/html', body:
        '<meta name="viewport" content="width=device-width,initial-scale=1"><script type="importmap">{"imports":{"@dimforge/rapier2d-compat":"./rapier-vendor.js"}}</script><div id="stage" style="width:min(100%,720px);height:480px"></div>'
    }))
    const override = process.env.GRAVEHOOK_GRAPHICS
    const query = new URLSearchParams()
    if(['webgl','canvas'].includes(override)) query.set('graphics',override)
    if(process.env.GRAVEHOOK_LIGHTING)query.set('lighting',process.env.GRAVEHOOK_LIGHTING)
    await page.goto(base + '/budget-cavern.html?' + query)
    const report = await page.evaluate(async ({ long, spectral }) => {
      const { mountDive } = await import('./dive-renderer.js'), host = document.querySelector('#stage')
      const { mountExpeditionScene } = await import('./expedition-scene.js')
      const { createDiveChain } = await import('./underwater.js')
      const renderer = await mountDive(host)
      const canvas = host.querySelector('canvas')
      const backend = canvas.getContext('2d') ? 'Canvas 2D' : 'WebGL'
      const ready = performance.now()
      // Report rAF presentation intervals separately from the CPU time spent drawing.
      const nextFrame = () => new Promise(r => requestAnimationFrame(r))
      const summary = values => {
        const ordered = [...values].sort((a, b) => a - b)
        return {
          p50: +ordered[Math.floor(ordered.length * .5)].toFixed(1), p95: +ordered[Math.floor(ordered.length * .95)].toFixed(1),
          max: +ordered.at(-1).toFixed(1), over34: ordered.filter(n => n > 34).length
        }
      }
      let peakHeap = performance.memory?.usedJSHeapSize ?? 0
      const scores = {}
      for (const [name, snapshot] of [['spectral', spectral], ['longRoute', long], ['reducedRoute', long]]) {
        const periods = [], cpu = [], chain = createDiveChain()
        let last = await nextFrame()
        for (let i = 0; i < 75; i++) {
          const stamp = await nextFrame(), start = performance.now()
          const state = { ...snapshot, tick: snapshot.tick + i }, reduced = name === 'reducedRoute'
          renderer.draw(state, reduced, undefined, chain.advance(state,reduced))
          if (i >= 5) { periods.push(stamp - last); cpu.push(performance.now() - start) }
          last = stamp
          peakHeap = Math.max(peakHeap, performance.memory?.usedJSHeapSize ?? 0)
        }
        scores[name] = { frame: summary(periods), draw: summary(cpu) }
      }
      // Count actual Phaser children during ordinary regional mounts. Bound live canvases through destroy/recreate.
      const original = Phaser.Game
      let observed
      Phaser.Game = class extends original { constructor(...args) { super(...args); observed = this } }
      let maxChildren = 0, maxText = 0, maxParticles = 0, maxCanvas = 0
      const regionHost = document.createElement('div')
      regionHost.style.cssText = 'width:320px;height:320px'
      document.body.append(regionHost)
      try {
        for (const order of ['expedition', 'ossuary-expedition', 'veil-leviathan', 'herd', 'ossuary-saint', 'mawspawn']) {
          const scene = mountExpeditionScene(regionHost, { seed: 42, order }, () => { }, () => { })
          for (let n = 0; n < 120 && !observed.scene.scenes[0]?.children?.list?.length; n++)await nextFrame()
          const children = observed.scene.scenes[0]?.children?.list ?? []
          if (!children.length) throw Error('Regional scene did not mount')
          maxChildren = Math.max(maxChildren, children.length)
          maxText = Math.max(maxText, children.filter(c => c.type === 'Text').length)
          maxParticles = Math.max(maxParticles, children.filter(c => /Particle/.test(c.type)).length)
          maxCanvas = Math.max(maxCanvas, regionHost.querySelectorAll('canvas').length)
          scene.dispose()
          for (let n = 0; n < 12 && regionHost.querySelector('canvas'); n++)await nextFrame()
          if(regionHost.querySelector('canvas,[data-cinematic]'))throw Error('Retired regional rendering surface still live')
          peakHeap = Math.max(peakHeap, performance.memory?.usedJSHeapSize ?? 0)
        }
      } finally { Phaser.Game = original; regionHost.remove() }
      return { backend, lighting:canvas.dataset.lighting, device:canvas.dataset.lightingDevice, resolution:canvas.dataset.lightingResolution, lightingError:canvas.dataset.lightingError, readyMs: Math.round(ready), scores, peakJSHeapMiB: Math.round(peakHeap / 1048576), maxChildren, maxText, maxParticleEmitters: maxParticles, maxCanvas }
    }, { long, spectral: spectral.snapshot })
    assert.ok(report.maxChildren > 0 && report.maxChildren <= 24 && report.maxText <= 10 && report.maxCanvas === 1 && report.maxParticleEmitters === 0)
    await page.goto(base + '/')
    await page.locator('#survey-action:enabled').waitFor({ state: 'attached' })
    await page.evaluate(async p => {
      const store = (await import('./profile-store.js')).createProfileStore()
      await store.importFile(p, await store.currentRevision())
    }, stash)
    await page.reload()
    await page.waitForFunction(() => document.querySelector('#survey-item')?.options.length === 40)
    await page.locator('#survey-storage > summary').click()
    await page.locator('#gear-filter').selectOption('overflow')
    await page.waitForFunction(() => document.querySelector('#survey-item')?.options.length === 200)
    const stashMs = Math.round(await page.evaluate(() => performance.now()))
    const stats = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]))
    await cdp.send('Page.setWebLifecycleState', { state: 'frozen' })
    const before = await stats()
    await new Promise(r => setTimeout(r, 700))
    const after = await stats()
    await cdp.send('Page.setWebLifecycleState', { state: 'active' })
    assert.deepEqual(errors, [])
    console.log(JSON.stringify({
      viewport, stashItems: 240, stashLoadMs: stashMs, stashHeapMiB: Math.round(before.JSHeapUsedSize / 1048576),
      frozenPageTaskMs: +((after.TaskDuration - before.TaskDuration) * 1000).toFixed(2), sampleMs: 700, ...report
    }))
    await page.close()
  }
} finally {
  await browser?.close()
  await new Promise(resolve => server.close(resolve))
}
