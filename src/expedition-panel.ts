import { controlHints } from './control-hints.js'
import { keyLabel } from './input-settings.js'
import { tileGuidePath } from './cavern.js'
import { fieldRegion, quarries, regionalKitCheckpoint, tools, toolPassages } from './field-kit.js'
import type { Profile } from './contract.js'
import { allOrders, regionForOrder, type CampaignRegion, type ExpeditionBank, type ExpeditionOrder, type ExpeditionTarget } from './campaign-content.js'
import { campaignStatus, crossExpeditionPassage, expeditionOptions, redeemSignature, settleExpeditionEvent, startExpedition } from './expedition-profile.js'
import { createBreachAudio } from './breach-audio.js'
import { mountExpeditionScene, type ExpeditionFrame, type ExpeditionStepEvent } from './expedition-scene.js'

const sourceNotes: Record<ExpeditionTarget, string> = {
  reliquary: 'West shelf · Carry the reliquary clear of the ribs and reel it to your anchor for silver.',
  'bell-jellies': 'East nursery · Guide the school into the ring, then bring its bells home.',
  mawspawn: 'Lower hollow · Ease the chain before its lunge. Pull at the exposed mantle. Each haul earns a token and can drop the Maw Spring.',
  'cursed-reliquary': 'Processional shelf · Ease the line when the curse flares. Pull wide of the stone.',
  'salt-witness': 'Salt choir · Approach the speaker. It offers freedom or a trade. You may also haul it to your anchor.',
  'ossuary-saint': 'Lower chapel · Approach the underside. Pry the open plate, pull in the mantle window and clear its choir.',
  'hollow-leviathan': 'Below the Veil · Three mantles hide the pale heart. Ease before a lunge and clear shades from your line.',
}
const orders = Object.keys(allOrders) as ExpeditionOrder[]
const targets = new Map(orders.flatMap(order => regionForOrder(order).targets.map(t => [t.id, t] as const)))
const entryLabel = (region: CampaignRegion) => region.id === 'hollow' ? 'Verge passage' : region.id === 'ossuary' ? 'Hollow stair' : 'Ossuary threshold'
const targetName = (id: ExpeditionTarget) => targets.get(id)!.name

function drawChart(canvas: HTMLCanvasElement, selected: readonly ExpeditionTarget[], region: CampaignRegion, state?: ExpeditionFrame) {
  const ctx = canvas.getContext('2d')!, scale = canvas.height / (region.height + 130)
  const x = (canvas.width - region.width * scale) / 2, y = 115 * scale
  ctx.fillStyle = '#151620'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(scale, scale)
  const size = region.tileSize
  ctx.strokeStyle = '#968578'
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.moveTo(region.entry.x, region.entry.y)
  ctx.lineTo(region.entry.x, -40)
  ctx.stroke()
  ctx.fillStyle = '#dfcbae'
  ctx.font = '36px Georgia'
  ctx.textAlign = 'center'
  ctx.fillText(entryLabel(region), region.entry.x, -58)
  for (let r = 0; r < region.rows.length; r++) for (let c = 0; c < region.rows[r].length; c++) {
    if (region.rows[r][c] !== '.') continue
    ctx.fillStyle = '#473c54'
    ctx.fillRect(c * size, r * size, size + 1, size + 1)
  }
  ctx.fillStyle = '#e8bd7a'
  ctx.fillRect(region.entry.x - 10, region.entry.y - 10, 20, 20)
  ctx.strokeStyle = '#e8bd7a'
  ctx.strokeRect(region.mooring.x - 12, region.mooring.y - 12, 24, 24)
  for (const gate of region.sealedGates) {
    ctx.strokeStyle = '#c29d89'
    ctx.strokeRect(gate.x - 10, gate.y - 12, 20, 24)
    ctx.beginPath()
    ctx.moveTo(gate.x - 8, gate.y - 10)
    ctx.lineTo(gate.x + 8, gate.y + 10)
    ctx.stroke()
  }
  for (const target of region.targets) {
    if (state?.banked.includes(target.id)) continue
    ctx.beginPath()
    ctx.arc(target.x, target.y, selected.includes(target.id) ? 19 : 9, 0, Math.PI * 2)
    ctx.fillStyle = selected.includes(target.id) ? '#d3b5e6' : '#82728f'
    ctx.fill()
  }
  if (state) {
    ctx.beginPath()
    for (const [i, p] of state.route.entries()) i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)
    ctx.strokeStyle = '#e7c182'
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(state.hook.x, state.hook.y, 13, 0, Math.PI * 2)
    ctx.fillStyle = '#a5f5d8'
    ctx.fill()
  }
  ctx.restore()
}

export function mountExpeditionPanel(host: HTMLElement, commit: (update: (profile: Profile) => Profile) => void, launchBack: () => void) {
  host.innerHTML = `<style>
    .hollow-course,.hollow-controls{display:flex;gap:10px 16px;align-items:center;flex-wrap:wrap}
    .hollow-course select{max-width:100%}.hollow-course label{display:grid;gap:3px}
    .hollow-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(115px,24%);gap:14px;align-items:start}
    #hollow-stage{width:100%;height:clamp(255px,50svh,520px);touch-action:none;user-select:none;background:#171824;border:1px solid #6a6072;box-sizing:border-box}
    #hollow-stage canvas{display:block;width:100%;height:100%;pointer-events:none}
    .hollow-map{display:block;max-width:100%;height:auto;margin:5px auto;border:1px solid #625968}
    #hollow-cue{min-height:1.5em;color:#f1dcae}.hollow-readings{font-variant-numeric:tabular-nums;color:#d3cbd9}
    @media(max-width:680px){.hollow-layout{display:block}.hollow-layout aside{margin-top:8px}.hollow-layout .hollow-map{max-height:130px;width:auto}}
    </style>
    <section id="hollow-preview"><h3>Expedition chart</h3><p id="hollow-gate"></p>
      <details id="hollow-orders" class="settings"><summary>Chart a regional order</summary>
        <div class="hollow-layout"><div><div class="hollow-course">
          <label>Order <select id="hollow-order"></select></label>
          <label>Departure <select id="hollow-start"><option value="entry">Verge passage</option><option value="rib-landing">Bell to Rib Landing</option></select></label>
        </div><p id="hollow-risk"></p><p id="hollow-pool"></p><p id="hollow-route"></p>
        <button class="primary" type="button" id="hollow-launch">Descend</button></div>
        <canvas class="hollow-map" id="hollow-preview-map" width="225" height="238" role="img" aria-label="Regional chart of the selected order, landing and sealed gates"></canvas></div>
        <details class="settings"><summary>Wick’s field notes</summary><ul id="hollow-bestiary"></ul></details>
        <details class="settings"><summary>Pell · Bell crew</summary><p id="hollow-pell"></p></details>
        <details class="settings"><summary>Sable’s sounding book</summary><p id="hollow-sable"></p></details>
        <details class="settings"><summary>The Auditor · permits and tokens</summary><p id="hollow-tokens"></p><button type="button" id="hollow-redeem">Redeem Maw Spring</button></details>
      </details><p id="hollow-result" role="status"></p><p id="hollow-materials"></p>
    </section>
    <section id="hollow-dive" hidden><h3 id="hollow-title"></h3>
      <div class="hollow-layout"><div><div id="hollow-stage" tabindex="0" role="group" aria-label="Regional cavern steering and reeling"></div>
      <p id="hollow-readings" class="hollow-readings"></p><p id="hollow-cue" role="status"></p></div>
      <aside><details class="settings" id="hollow-chart"><summary>Regional chart</summary><canvas class="hollow-map" id="hollow-live-map" width="225" height="238" aria-label="Hook and chain on the regional chart"></canvas></details>
      <p id="hollow-objective"></p><button type="button" id="hollow-locate">Read heading</button><p id="hollow-heading" role="status"></p></aside></div>
      <div class="hollow-controls"><button id="hollow-reel" type="button">Start reeling</button><button id="hollow-utility" type="button">Stun</button>
      <button id="hollow-second" type="button" hidden>Second utility</button><button id="hollow-pry" type="button" hidden>Pry the plate</button><button id="hollow-free" type="button" hidden>Free the witness</button>
      <button id="hollow-trade" type="button" hidden>Trade with the witness</button><button id="hollow-haul" type="button" hidden>Haul the witness</button>
      <button id="hollow-dock" type="button" hidden>Dock at Rib Landing</button><button id="hollow-cross" type="button" hidden>Cross the passage</button><button id="hollow-continue" type="button" hidden>Continue expedition</button>
      <button id="hollow-pause" type="button">Pause</button><button id="hollow-retreat" type="button">Return to town</button></div>
      <p id="hollow-input-help"></p>
    </section>`
  const get = <T extends HTMLElement>(id: string) => host.querySelector<T>('#hollow-' + id)!
  const btn = (id: string) => get<HTMLButtonElement>(id)
  const order = get<HTMLSelectElement>('order'), start = get<HTMLSelectElement>('start')
  const stage = get('stage'), audio = createBreachAudio()
  for (const key of orders) {
    const region = regionForOrder(key)
    let group = Array.from(order.querySelectorAll('optgroup')).find(g => g.label === region.name)
    if (!group) { group = document.createElement('optgroup'); group.label = region.name; order.append(group) }
    group.append(new Option(allOrders[key].name, key))
  }
  const requested = new URLSearchParams(location.search).get('seed')
  let previewSeed = requested !== null && /^\d+$/.test(requested) && Number(requested) <= 0xffffffff ?
    Number(requested) : crypto.getRandomValues(new Uint32Array(1))[0]
  let profile: Profile | undefined, blocked = false, activeId: string | undefined, paused = false
  let scene: ReturnType<typeof mountExpeditionScene> | undefined
  let lastTrace: ReturnType<NonNullable<typeof scene>['trace']> | undefined
  const set = (id: string, value: string) => { if (get(id).textContent !== value) get(id).textContent = value }

  function updatePreview() {
    if (!profile) return
    const key = order.value as ExpeditionOrder, status = campaignStatus(profile), choice = allOrders[key]
    const usedSeeds = new Set(profile.campaign?.history.map(run => run.seed))
    while (usedSeeds.has(previewSeed)) previewSeed = (previewSeed + 1) >>> 0
    const region = fieldRegion(regionForOrder(key, previewSeed),profile.fieldKit?.tool)
    const unlocked = region.id === 'hollow' ? status.unlocked : region.id === 'ossuary' ? status.ossuaryUnlocked : status.veilUnlocked
    const mooringOpen = status.openBanks.includes(region.mooring.id)
    set('gate', status.unlocked ? 'The Chain-Eater’s lair opens onto a ribbed shaft. Rib Landing lies on the eastern wall.' :
      'Bank the Chain-Eater in the Fractured Verge to open the lower passage.')
    get<HTMLDetailsElement>('orders').hidden = !status.unlocked
    const shore = !profile.campaign?.active && profile.survey?.status !== 'active' && profile.contract?.status !== 'active'
    order.disabled = start.disabled = blocked || !shore
    start.options[0].text = entryLabel(region)
    start.options[1].text = 'Bell to ' + region.mooring.name
    start.options[1].value = region.mooring.id
    start.options[1].disabled = !mooringOpen
    if (!mooringOpen) start.value = 'entry'
    const firstClear = region.id === 'hollow' ? 'The first Mawspawn haul opens the Ossuary.' :
      region.id === 'ossuary' ? 'The first Saint haul opens the Veil.' : 'The first Leviathan haul brings home its trophy.'
    const condition = region.id === 'ossuary' ? 'Bank the Abyssal Mawspawn first.' : 'Bank the Ossuary Saint first.'
    const passage = toolPassages[region.id as keyof typeof toolPassages]
    const landmark = passage ? ' ' + passage.name + (passage.tool === profile.fieldKit?.tool ? ' is open.' : ' opens with ' + tools[passage.tool] + '.') : ''
    set('route', landmark.trimStart() + ' ' + (unlocked ? firstClear : condition) + region.sealedGates.map(g => ' ' + g.name + ' remains sealed.').join(''))
    set('sable', status.pinnacleCleared ? '“The trophy came up warm. The line is still humming.”' : status.veilUnlocked ?
      '“The Saint’s seal is a chart. Its last mark lies beyond Pale Landing.”' : status.ossuaryUnlocked ?
      '“Listen by the salt choir. One voice there will answer.”' : '“Two sealed arches turn up in the old soundings. The eastern lamp marks a safe landing.”')
    const notes = region.targets.map(t => {
      const line = document.createElement('li')
      line.textContent = t.name + ' · ' + sourceNotes[t.id]
      return line
    })
    get('bestiary').replaceChildren(...notes)
    set('risk', choice.duration + ' · ' + choice.risk)
    const hunt = regionalKitCheckpoint(profile,key,previewSeed).kit?.quarry
    const quarry = hunt && quarries[hunt.id]
    const names = choice.targets.map(id=>hunt?.stage === 'hunt' && quarry?.target === id ? quarry.name : targetName(id))
    set('pool', 'Bring home ' + names.join(', ') + '. Reward · ' + choice.reward + '.' +
      (quarry && hunt ? (hunt.stage === 'hunt' ? ' Named prize · ' + quarry.prize + '.' :
        ' Wick’s trail · ' + (hunt.stage === 'sign' ? 'look for signs of ' : 'sight ') + quarry.name + '.') : ''))
    set('pell', (mooringOpen ? '“The Bell can take you straight to ' + region.mooring.name + '.”' :
      '“Find Wick’s lamp at ' + region.mooring.name + '. We can sail back there once you reach it.”') +
      (status.hold ? ' Choir Landing has opened the Bell’s hold.' : status.crew ? ' The Rib Landing crew is aboard.' : ''))
    set('tokens', 'Mawspawn tokens ' + status.tokens + ' / ' + status.price + '. The Maw Spring winch can also drop from a mantle haul.')
    btn('redeem').disabled = blocked || !shore || status.hasSignature || status.tokens < status.price
    set('redeem', status.hasSignature ? 'Maw Spring acquired' : 'Redeem Maw Spring')
    btn('launch').disabled = blocked || !shore || !unlocked
    const last = profile.campaign?.history.at(-1)
    const completedHunt = last?.kit?.quarry
    const found = completedHunt && quarries[completedHunt.id]
    const journal = found && last ? last.fieldNote ? ' ' + found.name + (completedHunt?.stage === 'sign' ? ' left signs here.' : ' was sighted here.') :
      completedHunt?.stage === 'hunt' && last.banked.includes(found.target) ? ' ' + found.prize + ' recovered from ' + found.name + '.' : '' : ''
    set('result', !last ? '' : (last.outcome === 'completed' ? 'Order complete.' : last.outcome === 'broken' ? 'The chain broke.' : 'Back in town.') +
      (last.banked.length ? ' Banked ' + last.banked.map(targetName).join(', ') + '.' : '') +
      journal + (last.bargain === 'free' ? ' The Salt Witness is free.' : last.bargain === 'trade' ? ' The Salt Witness accepted your trade.' : '') +
      (last.banked.includes('hollow-leviathan') ? ' The Deep whispers, “At last, the line goes slack.”' : last.banked.includes('mawspawn') ? ' The Deep answers from below. “You felt me pull back.”' : ''))
    const stash = Object.entries(status.materials).map(([name, n]) => n + ' ' + name)
    if (status.witnessFavor) stash.push('Witness favor ' + status.witnessFavor)
    set('materials', stash.join(' · '))
    drawChart(get<HTMLCanvasElement>('preview-map'), choice.targets, region)
  }
  order.onchange = updatePreview
  btn('launch').onclick = () => {
    if (!profile || blocked) return
    if (profile.settings.sound) audio.unlock()
    commit(p => startExpedition(p, order.value as ExpeditionOrder, previewSeed, start.value as ExpeditionBank))
  }
  btn('redeem').onclick = () => commit(redeemSignature)

  function readings(s: ExpeditionFrame) {
    const active = profile?.campaign?.active
    if (!active) return
    const region = fieldRegion(regionForOrder(active.order, active.seed),active.kit?.tool)
    const hauling = s.phase === 'latched' || s.phase === 'reeling'
    const unavailable = blocked || paused
    set('readings', 'Line ' + (s.length / 10).toFixed(1) + ' / ' + (s.reach / 10).toFixed(0) + ' m · Integrity ' + Math.ceil(s.integrity) +
      '%' + ((s.contact === 'reliquary' || s.contact === 'cursed-reliquary') ? ' · Cargo ' + Math.ceil(s.cargoIntegrity) + '%' : '') + (hauling ? ' · Tension ' + Math.round(s.tension) + '% · Resistance ' + Math.ceil(s.resistance) + '%' : '') +
      (s.contact === 'hollow-leviathan' ? ' · Mantle ' + s.bossPhase + ' / 3' : ''))
    set('cue', paused ? 'Expedition paused.' : s.cue)
    const targets: readonly ExpeditionTarget[] = allOrders[active.order].targets
    const next = targets.filter(t => !s.banked.includes(t) && !(t === 'salt-witness' && (s.bargain === 'free' || s.bargain === 'trade')))
    const named = s.quarry
    const visibleName = (id: ExpeditionTarget) => named?.stage === 'hunt' && named.target === id ? named.name : targetName(id)
    const trail = !named ? '' : named.stage === 'hunt' ? 'Fixed prize · ' + quarries[named.id].prize + '. ' :
      named.name + ' · ' + (named.observed ? 'Field note saved. Return on a later voyage.' :
        named.stage === 'sign' ? 'Find its signs in the lantern light.' : 'Approach for a sighting.') + ' '
    set('objective', trail + (s.contact ? visibleName(s.contact) + ' · ' + sourceNotes[s.contact] : next.map(visibleName).join(' · ')))
    for (const action of ['free', 'trade', 'haul'] as const) {
      btn(action).hidden = s.bargain !== 'offered'
      btn(action).disabled = unavailable
    }
    btn('second').hidden = !s.second
    if (s.second) {
      btn('second').disabled = unavailable || !s.second.eligible
      set('second',s.second.name + ' · ' + keyLabel('Digit2') + (s.second.cooldownTicks ? ' · ' + Math.ceil(s.second.cooldownTicks / 30) + ' s' : ''))
    }
    btn('pry').hidden = !s.armor
    btn('pry').disabled = unavailable || !s.armor?.eligible
    if (s.armor) set('pry', s.armor.eligible ? 'Pry the open plate' : s.armor.open ? 'Plate exposed' : 'Plate closed')
    btn('reel').disabled = unavailable || !hauling || s.bargain === 'offered'
    set('reel', s.phase === 'reeling' ? 'Ease the chain' : 'Start reeling')
    const clearingBrood = s.adds.length > 0
    const bracing = active.tuning.build === 1 && s.tension > 0
    const shocking = active.tuning.build === 2 && s.cue.startsWith('Lunge!')
    btn('utility').hidden = !clearingBrood && !bracing && !shocking
    btn('utility').disabled = unavailable || !hauling || (clearingBrood && s.tension > 55)
    set('utility', (clearingBrood ? (s.contact === 'ossuary-saint' ? 'Silence choir' : s.contact === 'hollow-leviathan' ? 'Clear shades' : 'Clear brood') : shocking ? 'Interrupt lunge' : 'Brace the chain') + ' · ' + keyLabel('Digit1'))
    btn('dock').hidden = s.phase !== 'steering' || s.bank === region.mooring.id || !s.mooringOpen ||
      Math.hypot(s.hook.x - region.mooring.x, s.hook.y - region.mooring.y) > region.mooring.radius
    set('dock', 'Dock at ' + region.mooring.name)
    btn('dock').disabled = unavailable
    btn('cross').hidden = !s.exit?.nearby
    btn('cross').disabled = unavailable || !s.exit?.open
    if (s.exit?.nearby) set('cross',s.exit.open ? 'Cross into ' + regionForOrder(s.exit.destination).name : 'Passage sealed')
    btn('continue').hidden = s.phase !== 'banked'
    btn('continue').disabled = unavailable
    btn('retreat').disabled = unavailable
    btn('pause').disabled = blocked
    set('pause', paused ? 'Resume' : 'Pause')
    if (get<HTMLDetailsElement>('chart').open) drawChart(get<HTMLCanvasElement>('live-map'), targets, region, s)
  }
  function onStep(s: ExpeditionFrame, events: ExpeditionStepEvent[]) {
    readings(s)
    const id = activeId
    if (!id) return
    if (s.exit && events.some(e=>e.type === 'passage-crossed')) {
      const nextOrder = s.exit.destination
      commit(p => p.campaign?.active?.id === id ? crossExpeditionPassage(p,nextOrder,(p.campaign.active.seed+1)>>>0) : p)
      return
    }
    const durable = events.filter(e => ['mooring-reached', 'docked', 'banked', 'field-note', 'bargain-resolved', 'broken', 'aborted'].includes(e.type))
    if (!durable.length) return
    if (profile?.settings.sound && durable.some(e => e.type === 'banked')) void audio.play()
    commit(p => durable.reduce((next, e) => settleExpeditionEvent(next, id, { ...e, integrity: s.integrity, bank: s.bank }), p))
  }
  btn('reel').onclick = () => scene?.command(scene.snapshot().phase === 'reeling' ? 'reel-stop' : 'reel-start')
  btn('cross').onclick = () => scene?.command('cross-passage')
  btn('dock').onclick = () => scene?.command('dock')
  btn('continue').onclick = () => scene?.command('continue')
  btn('retreat').onclick = () => scene?.command('abort')
  for (const action of ['free','trade','haul','pry'] as const) btn(action).onclick = () => scene?.command(action)
  btn('locate').onclick = () => {
    const active = profile?.campaign?.active, s = scene?.snapshot()
    if (!active || !s) return
    const region = fieldRegion(regionForOrder(active.order,active.seed),active.kit?.tool)
    const target = s.targets[0], destination = s.contact ? s.route[0] : target ?? region.mooring
    const path = tileGuidePath(region.rows,region.tileSize,s.hook,destination)
    const next = path.find(p=>Math.hypot(p.x-s.hook.x,p.y-s.hook.y)>6)
    if (!next) { set('heading','You are at the marked location.'); return }
    const dx = next.x-s.hook.x, dy = next.y-s.hook.y
    const angle = Math.round(Math.atan2(dy,dx)/(Math.PI/4))
    const bearing = ['east','southeast','south','southwest','west','northwest','north','northeast'][(angle+8)%8]
    set('heading',(s.contact ? 'Anchor' : target?.name ?? region.mooring.name) + ' · next clear stretch ' + Math.ceil(Math.hypot(dx,dy)/10) + ' m ' + bearing + '.')
  }
  btn('second').onclick = () => scene?.command('utility-two')
  btn('utility').onclick = () => scene?.command('utility')
  btn('pause').onclick = () => scene?.pause()
  Object.assign(window, { gravehookExpedition: { snapshot: () => scene?.snapshot(), trace: () => scene?.trace() ?? lastTrace, previousTrace: () => lastTrace,
    worldToScreen: (p: { x: number, y: number }) => scene?.worldToScreen(p) } })
  return (next: Profile | undefined, disabled: boolean, view: string) => {
    profile = next
    blocked = disabled
    const active = next?.campaign?.active
    host.hidden = !next || (!active && view !== 'workshop')
    get('preview').hidden = Boolean(active)
    get('dive').hidden = !active
    if (scene && activeId !== active?.id) {
      lastTrace = scene.trace()
      scene.dispose()
      scene = undefined
      activeId = undefined
      if (!active && view !== 'workshop') launchBack()
    }
    if (!active || !next) { if (!host.hidden) updatePreview(); return }
    if (!scene) {
      activeId = active.id
      const controls = controlHints()
      const hint = 'Drag to steer or use ' + controls.steer + '. Hold ' + controls.reel + ' or tap the reel button to pull.'
      stage.setAttribute('aria-label','Regional cavern. ' + hint)
      stage.setAttribute('aria-keyshortcuts',controls.steerKeys + ' ' + controls.reel)
      set('input-help',hint + ' ' + controls.chart + ' opens the chart. Escape pauses.')
      btn('reel').setAttribute('aria-keyshortcuts',controls.reel)
      btn('pause').setAttribute('aria-keyshortcuts','Escape')
      btn('utility').setAttribute('aria-keyshortcuts',controls.primary)
      btn('second').setAttribute('aria-keyshortcuts',controls.second)
      get('chart').querySelector('summary')?.setAttribute('aria-keyshortcuts',controls.chart)
      paused = false
      set('heading','')
      set('title', regionForOrder(active.order).name + ' · ' + allOrders[active.order].name)
      get<HTMLDetailsElement>('chart').open = !matchMedia('(max-width:680px)').matches
      scene = mountExpeditionScene(stage, expeditionOptions(next), onStep, p => { paused = p; if (scene) readings(scene.snapshot()) }, () => {
        const chart = get<HTMLDetailsElement>('chart')
        chart.open = !chart.open
      })
      stage.focus({ preventScroll: true })
    }
    scene.setBlocked(blocked)
    readings(scene.snapshot())
  }
}
