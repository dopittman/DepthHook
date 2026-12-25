import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { serve } from './serve.mjs'
import { verifyDiveRecordings } from './dive-replay.mjs'
import { decodeProfile } from '../dist/contract.js'

const server = await serve()
let browser
try {
  browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  await page.route('**/current-trial.html', route => route.fulfill({
    contentType: 'text/html', body:
      '<meta name="viewport" content="width=device-width,initial-scale=1"><script type="importmap">{"imports":{"@dimforge/rapier2d-compat":"./rapier-vendor.js"}}</script><canvas width="360" height="500" style="touch-action:none" aria-label="Test current"></canvas>'
  }))
  await page.goto('http://127.0.0.1:' + server.address().port + '/current-trial.html')
  await page.evaluate(async () => {
    const { createHookPhysics } = await import('./hook-physics.js')
    const { tileSegmentClear, moveWithinWalls } = await import('./cavern.js')
    const { extendRouteIn } = await import('./dive-route.js')
    const canvas = document.querySelector('canvas'), ctx = canvas.getContext('2d')
    const rows = ['#########', '#.......#', '#.......#', '#.......#', '#.......#', '#.......#', '#.......#', '#.......#', '#.......#', '#.......#', '#########']
    const clear = (a, b) => tileSegmentClear(rows, 40, a, b, 5)
    const registry = new Map()
    const origin = { x: 168, y: 62 }
    let route, physics, tick, input = { x: 0, y: 0 }, braked = true
    function reset() {
      physics?.dispose()
      physics = createHookPhysics(origin)
      tick = 0
      route = { points: [origin], length: 0 }
      input = { x: 0, y: 0 }
      braked = true
    }
    reset()
    function aim(e) {
      const rect = canvas.getBoundingClientRect(), tip = route.points.at(-1)
      const dx = e.clientX - rect.left - tip.x, dy = e.clientY - rect.top - tip.y, m = Math.max(1, Math.hypot(dx, dy))
      input = { x: dx / m, y: dy / m }
      braked = false
    }
    canvas.onpointerdown = e => { if (e.isPrimary) { canvas.setPointerCapture(e.pointerId); aim(e) } }
    canvas.onpointermove = e => { if (canvas.hasPointerCapture(e.pointerId)) aim(e) }
    const release = () => { input = { x: 0, y: 0 }; braked = true }
    canvas.onpointerup = canvas.onpointercancel = release
    window.trial = {
      reset,
      install(id) {
        if (id !== 'silt-jet' || registry.has(id)) throw Error('Unknown or repeated trial current')
        registry.set(id, p => p.y >= 115 && p.y < 245 ? Math.max(0, 1 - Math.abs(p.y - 180) / 65) * 66 : 0)
      },
      remove: () => registry.clear(),
      advance(n) {
        for (let i = 0; i < n; i++) {
          const from = route.points.at(-1), delta = physics.step(from, input, ++tick)
          // Integrate the optional lane at the same 30 Hz collision boundary as the hook.
          if (!braked) for (const flow of registry.values()) delta.x += flow(from) / 30
          const end = moveWithinWalls(from, delta, clear)
          route = extendRouteIn(route, end, 800, clear).route
          physics.constrain(from, delta, route.points.at(-1))
        }
        ctx.fillStyle = '#17252a'; ctx.fillRect(0, 0, 360, 500)
        if (registry.size) { ctx.fillStyle = '#315a64'; ctx.fillRect(40, 115, 280, 130) }
        ctx.strokeStyle = '#e2bd7b'; ctx.beginPath(); route.points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke()
        const hook = route.points.at(-1); ctx.fillStyle = '#fff'; ctx.fillRect(hook.x - 3, hook.y - 3, 6, 6)
        return { tick, hook: { ...hook }, route: structuredClone(route), braked }
      }
    }
  })
  const cd = await page.context().newCDPSession(page)
  async function pull() {
    await page.evaluate(() => trial.reset())
    await cd.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 176, y: 390 }] })
    const state = await page.evaluate(() => trial.advance(40))
    await cd.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    const stopped = await page.evaluate(() => trial.advance(60))
    assert.ok(stopped.braked)
    assert.deepEqual((await page.evaluate(() => trial.advance(30))).hook, stopped.hook)
    return state
  }
  const baseline = await pull()
  await page.evaluate(() => trial.install('silt-jet'))
  await assert.rejects(page.evaluate(() => trial.install('silt-jet')))
  await assert.rejects(page.evaluate(() => trial.install('unregistered')))
  const modified = await pull()
  assert.ok(modified.hook.x > baseline.hook.x + 12)
  await page.evaluate(() => trial.remove())
  assert.deepEqual(await pull(), baseline)
  for (const name of ['before', 'after']) {
    const file = JSON.parse(await readFile(new URL('../Docs/Fixtures/p24-' + name + '.json', import.meta.url), 'utf8'))
    const decoded = decodeProfile(file)
    const checked = await page.evaluate(async p => (await import('./contract.js')).decodeProfile(p), file)
    assert.deepEqual(checked, decoded)
  }
  verifyDiveRecordings()
  console.log('Parked silt jet · 390×844 one-thumb input · ' + (modified.hook.x - baseline.hook.x).toFixed(1) + ' units of drift · removal reproduced the baseline · both P2.4 saves decoded.')
} finally {
  await browser?.close()
  await new Promise(resolve => server.close(resolve))
}
