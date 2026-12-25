import { drawAnomalies } from './anomaly-map.js'
import { fieldLoadout, fieldRegion } from './field-kit.js'
import { campaignStatus } from './expedition-profile.js'
import { chartBranches, chartStatus, launchChart, pinBranch } from './abyssal-chart.js'
import { allOrders, regionForOrder } from './campaign-content.js'
import { cavernRows, verge } from './cavern.js'
import { appliesTo, chartRules, type ChartModifier } from './chart-rules.js'
import type { Profile } from './contract.js'
import { createMasteredPull } from './mastered-line.js'
import {
  claimMooringJob, crateSize, lastMooringJob, lineMastery, linePools, mooringEarnings, offlineEstimate,
  settleLinePull, startMooringJob, stopMooringJob, unloadCrate, type MooringJob
} from './mooring-jobs.js'

type Branch = typeof chartBranches[number]
export function mountEndgameBench(host: HTMLElement, commit: (update: (profile: Profile) => Profile) => void) {
  host.innerHTML = `<details class="settings" id="abyssal-chart"><summary>Abyssal Chart · anomalies</summary>
    <p id="chart-balance"></p><canvas id="anomaly-map" width="350" height="240" style="max-width:100%;height:auto" role="img" aria-label="Mapped anomalies"></canvas><p>◇ Anomaly · □ Bell · ⚑ Pinned source</p><label>Explored branch <select id="chart-branch"></select></label>
    <button type="button" id="chart-pin">Pin this source</button><p id="chart-source"></p>
    <fieldset id="chart-rules"><legend>Contract modifiers</legend></fieldset><p id="chart-preview"></p>
    <button type="button" id="chart-launch">Spend 1 Chart and descend</button><p id="chart-receipts"></p></details>
    <details class="settings" id="mooring-watch"><summary>Fork Landing · mastered lines</summary>
    <p id="line-mastery"></p><fieldset id="line-settings"><legend>Line orders</legend>
    <label>Target priority <select id="line-target"></select></label>
    <label>Catch limit <input id="line-count" type="number" min="1" max="100" value="5"></label>
    <label>Material limit <input id="line-cap" type="number" min="1" max="200" value="20"></label>
    <label>Minutes away <input id="line-time" type="number" min="1" max="480" value="480"></label>
    <button type="button" id="line-start">Run repeat queue</button><button type="button" id="line-offline">Leave an offline line</button></fieldset>
    <p id="line-rules"></p><p id="line-status" role="status"></p>
    <canvas id="line-map" width="192" height="252" role="img" aria-label="Mastered line, selected target and hook at Fork Landing"></canvas>
    <div><button type="button" id="line-reel">Take reel</button><button type="button" id="line-ease">Take line and ease</button>
    <button type="button" id="line-stop">Stop line</button><button type="button" id="line-claim">Claim watch</button>
    <button type="button" id="line-unload">Unload crate</button></div><p id="line-wallet"></p></details>`
  const get = <T extends HTMLElement>(id: string) => host.querySelector<T>('#' + id)!
  const button = (id: string) => get<HTMLButtonElement>(id)
  const branch = get<HTMLSelectElement>('chart-branch'), target = get<HTMLSelectElement>('line-target')
  const mods = Object.keys(chartRules) as ChartModifier[]
  for (const mod of mods) {
    const label = document.createElement('label'), box = document.createElement('input')
    box.type = 'checkbox'
    box.value = mod
    label.append(box, ' ' + chartRules[mod].name + ' ')
    get('chart-rules').append(label)
  }
  for (const [value, label] of Object.entries({ smallest: 'Smallest mastered', valuable: 'Highest material yield', safest: 'Most practiced', wisp: 'Wisp', gutfin: 'Gutfin', shardback: 'Shardback' })) {
    target.add(new Option(label, value))
  }
  const boxes = Array.from(get('chart-rules').querySelectorAll('input'))
  const chosen = () => boxes.filter(b => b.checked && !b.disabled).map(b => b.value as ChartModifier)
  const limits = () => ({ count: get<HTMLInputElement>('line-count').valueAsNumber, material: get<HTMLInputElement>('line-cap').valueAsNumber, minutes: get<HTMLInputElement>('line-time').valueAsNumber })
  let profile: Profile | undefined, blocked = false, pull: ReturnType<typeof createMasteredPull> | undefined
  let chartSeed = crypto.getRandomValues(new Uint32Array(1))[0]
  let key = '', waiting = false, chartKey = '', frameAt = 0, carry = 0, paintedAt = 0
  function edit(id: string, action: (p: Profile) => Profile) {
    commit(p => {
      try { return action(p) }
      catch (e) { get(id).textContent = (e as Error).message; return p }
    })
  }
  function chartView() {
    if (!profile) return
    const chart = chartStatus(profile), unlocked = chartBranches.filter(b => chart.known.has(allOrders[b].targets[0]))
    get('abyssal-chart').hidden = !unlocked.length
    if (!unlocked.length) return
    const signature = unlocked.join('/') + '|' + profile.endgame?.pin
    if (signature !== chartKey) {
      const keep = profile.endgame?.pin ?? (branch.value as Branch)
      branch.replaceChildren(...unlocked.map(b => new Option(regionForOrder(b).name + ' › ' + allOrders[b].name, b)))
      branch.value = unlocked.includes(keep) ? keep : unlocked[0]
      chartKey = signature
    }
    const used = new Set(profile.campaign?.history.map(r => r.seed))
    while (used.has(chartSeed)) chartSeed = (chartSeed + 1) >>> 0
    const order = branch.value as Branch, pool = allOrders[order].targets[0]
    const region = fieldRegion(regionForOrder(order, chartSeed), fieldLoadout(profile)?.tool)
    drawAnomalies(get<HTMLCanvasElement>('anomaly-map'),region,unlocked,order,profile.endgame?.pin,campaignStatus(profile).openBanks.includes(region.mooring.id),
      id => { branch.value = id; chartView() })
    get('chart-balance').textContent = chart.charts + ' Charts · Tier ' + chart.tier + ' · ' + chart.clears + ' modified clears'
    get('chart-source').textContent = region.mooring.name + ' › ' + (region.targets.find(t => t.id === pool)?.name ?? pool) +
      (profile.endgame?.pin ? ' · Pinned source: ' + allOrders[profile.endgame.pin].name : '')
    for (const box of boxes) {
      const eligible = appliesTo(box.value as ChartModifier, pool)
      box.parentElement!.hidden = !eligible
      box.disabled = !eligible
      if (!eligible) box.checked = false
    }
    const selected = chosen()
    let error = ''
    try { chart.gate(order, selected) } catch (e) { error = (e as Error).message }
    get('chart-preview').textContent = selected.map(m => chartRules[m].risk + ' Bank this target for ' + chartRules[m].amount + ' ' + chartRules[m].material + '.').join(' ') +
      (error ? ' ' + error : ' Entry costs 1 Chart. A retreat keeps each banked haul.')
    button('chart-launch').disabled = blocked || Boolean(error)
    button('chart-pin').disabled = blocked || profile.endgame?.pin === order
    get('chart-receipts').textContent = Object.entries(chart.materials).map(([name, n]) => n + ' ' + name).join(' · ')
  }
  branch.onchange = chartView
  boxes.forEach(box => box.onchange = chartView)
  button('chart-pin').onclick = () => edit('chart-preview', p => pinBranch(p, branch.value as Branch))
  button('chart-launch').onclick = () => edit('chart-preview', p => launchChart(p, branch.value as Branch, chosen(), chartSeed))
  for (const [id, mode] of [['line-start', 'queue'], ['line-offline', 'offline']] as const) {
    button(id).onclick = () => edit('line-status', p => startMooringJob(p, mode, target.value as Parameters<typeof startMooringJob>[2], limits()))
  }
  button('line-stop').onclick = () => { const job = profile && lastMooringJob(profile); if (job) edit('line-status', p => stopMooringJob(p, job.id)) }
  button('line-claim').onclick = () => { const job = profile && lastMooringJob(profile); if (job) edit('line-status', p => claimMooringJob(p, job.id)) }
  button('line-unload').onclick = () => edit('line-status', unloadCrate)
  button('line-reel').onclick = () => pull?.control('reel-start')
  button('line-ease').onclick = () => pull?.control('reel-stop')
  function lineView() {
    if (!profile) return
    const job = lastMooringJob(profile), mastery = lineMastery(profile), wallet = mooringEarnings(profile)
    const running = job && !job.stopped, owed = job?.mode === 'offline' && !job.claimed
    get('line-mastery').textContent = (profile.openMoorings?.length ? 'Fork Landing · ' : 'Open Fork Landing · ') +
      Object.entries(mastery.clears).map(([t, n]) => linePools[t as keyof typeof linePools].label + ' ' + Math.min(n, 5) + '/5').join(' · ')
    get<HTMLFieldSetElement>('line-settings').disabled = blocked || running || owed || !mastery.eligible.length
    get('line-rules').textContent = 'Release at 60% tension or a warning. Brace above 45% or shock an active warning when fitted. Manual control ends repeats after this pull.'
    const status = get('line-status')
    if (job?.mode === 'offline') {
      const estimate = offlineEstimate(job, Math.trunc(Date.now()))
      status.textContent = (job.claimed ? 'Claimed' : job.stopped ? 'Stopped · ' + job.stopped.reason : 'Offline watch') + ' · ' + linePools[job.target].label +
        ' · ' + Math.floor(estimate.elapsed / 60000) + ' min · ' + estimate.units + ' ' + estimate.material + ' · ' + estimate.xp + ' XP · ' + Math.floor(3600 / job.secondsPerCatch) + ' catches/hour. Cap ' + job.limits.minutes + ' min.'
    } else if (job?.stopped) status.textContent = 'Line stopped · ' + job.stopped.reason + ' · ' + job.pulls.length + ' banked.'
    else if (!job) status.textContent = 'Measure a repeat haul before setting an offline line. A watch can run for up to eight hours.'
    const nextKey = running && job.mode === 'queue' ? job.id + '/' + job.pulls.length : ''
    if (nextKey !== key) {
      pull?.dispose()
      pull = nextKey ? createMasteredPull(job!) : undefined
      key = nextKey
      waiting = false
      carry = 0
      frameAt = performance.now()
    }
    button('line-stop').hidden = !running
    button('line-claim').hidden = !owed
    button('line-unload').hidden = !wallet.crate || Boolean(running)
    for (const id of ['line-stop', 'line-claim', 'line-unload']) button(id).disabled = blocked
    for (const id of ['line-reel', 'line-ease']) button(id).hidden = !pull
    get('line-map').hidden = !pull
    get('line-wallet').textContent = 'Overflow crate ' + wallet.crate + '/' + crateSize + ' · ' + wallet.xp + ' XP' + Object.entries(wallet.materials).map(([n, v]) => ' · ' + v + ' ' + n).join('')
  }
  function paint(job: MooringJob) {
    if (!pull) return
    const state = pull.snapshot(), canvas = get<HTMLCanvasElement>('line-map'), c = canvas.getContext('2d')
    if (c) {
      c.setTransform(canvas.width / verge.width, 0, 0, canvas.height / verge.height, 0, 0)
      c.fillStyle = '#151c20'; c.fillRect(0, 0, verge.width, verge.height)
      c.fillStyle = '#52626a'
      cavernRows(job.seed).forEach((row, y) => [...row].forEach((cell, x) => { if (cell === '#') c.fillRect(x * 48, y * 48, 48, 48) }))
      c.beginPath()
      state.route.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y))
      c.strokeStyle = '#e2bc72'; c.lineWidth = 6; c.stroke()
      const mark = state.targets.find(t => t.id === job.target)
      if (mark) { c.fillStyle = '#8cbeab'; c.fillRect(mark.x - 10, mark.y - 10, 20, 20) }
      c.fillStyle = '#fff'; c.fillRect(state.hook.x - 7, state.hook.y - 7, 14, 14)
    }
    get('line-status').textContent = linePools[job.target].label + ' · ' + job.pulls.length + ' banked · ' + pull.reason() +
      (state.capture ? ' · ' + Math.round(state.capture.tension) + '% tension' : '')
    const available = !blocked && ['latched', 'reeling'].includes(state.phase)
    button('line-reel').disabled = button('line-ease').disabled = !available
  }
  let timer: number | undefined
  function stepLine() {
    if (!profile || host.hidden || blocked || document.hidden) { frameAt = 0; return }
    const job = lastMooringJob(profile)
    if (!job || job.stopped) return
    if (job.mode === 'offline') {
      if (Date.now() - paintedAt > 1000) { lineView(); paintedAt = Date.now() }
      return
    }
    if (!pull || waiting) return
    const now = performance.now()
    carry += frameAt ? Math.min(150, now - frameAt) : 0
    frameAt = now
    while (carry >= 1000 / 30 && !pull.result()) { pull.advance(Date.now()); carry -= 1000 / 30 }
    if (Date.now() - paintedAt > 100) { paint(job); paintedAt = Date.now() }
    const result = pull.result()
    if (result) {
      waiting = true
      edit('line-status', p => settleLinePull(p, job.id, job.pulls.length, result))
    }
  }
  function schedule() {
    window.clearInterval(timer)
    frameAt = 0
    const job = profile && lastMooringJob(profile)
    if (job && !job.stopped && !host.hidden && !blocked && !document.hidden) {
      timer = window.setInterval(stepLine, job.mode === 'offline' ? 1000 : 33)
    }
  }
  document.addEventListener('visibilitychange', schedule)
  return (next: Profile | undefined, disabled: boolean, view: string) => {
    profile = next
    blocked = disabled
    host.hidden = !next || view !== 'workshop' || Boolean(next.campaign?.active) || next.survey?.status === 'active' || next.contract?.status === 'active'
    schedule()
    if (host.hidden) { pull?.dispose(); pull = undefined; key = ''; return }
    chartView()
    lineView()
  }
}
