import { keyLabel } from './input-settings.js'
import type { Profile } from './contract.js'
import { hasCandle, fitCandle } from './chase-items.js'
import { allOrders, regionForOrder, type ExpeditionOrder, type ExpeditionTarget } from './campaign-content.js'
import { fitFieldKit, kitAccess, kitSets, lamps, tools, quarries, quarryIds, quarryStage, type FieldKitLedger, type FieldLamp, type FieldTool, type QuarryId } from './field-kit.js'

const orders = Object.keys(allOrders) as ExpeditionOrder[]
const source = (id: QuarryId) => orders.find(order => allOrders[order].targets.length === 1 && (allOrders[order].targets as readonly ExpeditionTarget[]).includes(quarries[id].target))!
const stageName = {sign:'Look for signs',sight:'Approach for a sighting',hunt:'Bank the named catch',caught:'Prize recovered'}
export function mountFieldKitBench(host: HTMLElement, commit: (update: (p: Profile) => Profile) => void) {
  host.innerHTML = `<details class="settings"><summary>Wick’s field locker</summary>
    <label>Lantern <select id="kit-lamp"></select></label>
    <label>Second utility <select id="kit-tool"></select></label>
    <p id="kit-effect"></p><label>Wick’s rumors <select id="kit-pin"></select></label><p id="kit-source"></p>
    <button type="button" id="kit-fit">Fit field kit</button>
    <details class="settings"><summary>Dead haulers’ rigs</summary><ul id="kit-sets"></ul></details></details>`
  const select = (id: string) => host.querySelector<HTMLSelectElement>('#kit-' + id)!
  const lamp = select('lamp'), tool = select('tool'), pin = select('pin'), fit = host.querySelector<HTMLButtonElement>('#kit-fit')!
  let profile: Profile | undefined
  const show = (id:string,value:string) => { host.querySelector<HTMLElement>('#kit-' + id)!.textContent = value }
  function notes() {
    if (!profile) return
    const power = { brake:'Ease tension every nine seconds.', lung:'Vent all tension once per haul.', chime:'Strike ten resistance and ease the chain.', thread:'Cut fourteen resistance and ease tension.' } as const
    const glass = lamp.value === 'candle' ? 'The candle holds its fuel during a haul.' : lamp.value === 'oil' ? 'Standard light and dimming.' :
      lamp.value === 'brine' ? 'Reveals Hollow hunts and the Ember Wisp in a lit Verge shaft.' : lamp.value === 'choir' ? 'Reveals Ossuary hunts.' : 'Reveals Veil hunts.'
    show('effect', glass + (tool.value ? ' ' + power[tool.value as FieldTool] + ' Activate with ' + keyLabel('Digit2') + '.' : ''))
    if (!pin.value) { show('source',''); return }
    const id = pin.value as QuarryId, q = quarries[id], order = source(id)
    show('source', q.rumor + ' ' + regionForOrder(order).name + ' · ' + allOrders[order].name + ' · ' + lamps[q.lamp] +
      '. ' + stageName[quarryStage(profile,id)] + '. Fixed prize · ' + q.prize + '.' + (id === 'cold-cantor' ? ' Its lens extends the light.' : id === 'ink-witness' ? ' The Inkstone shortens utility recovery.' : ''))
  }
  lamp.onchange = tool.onchange = pin.onchange = notes
  fit.onclick = () => {
    const kit:FieldKitLedger = {lamp:lamp.value === 'candle' ? 'oil' : lamp.value as FieldLamp}
    if (tool.value) kit.tool = tool.value as FieldTool
    if (pin.value) kit.pin = pin.value as QuarryId
    const candle = lamp.value === 'candle'
    commit(p => fitFieldKit(fitCandle(p,candle),kit))
  }
  return (next:Profile|undefined, blocked:boolean, view:string) => {
    profile = next
    host.hidden = !next || view !== 'workshop' || Boolean(next.campaign?.active) || !kitAccess(next).open
    if (host.hidden || !next) return
    const access = kitAccess(next)
    lamp.replaceChildren(...access.lights.map(id=>new Option(lamps[id],id)))
    if (hasCandle(next)) lamp.append(new Option('Candle of the Drowned','candle'))
    lamp.value = next.chase?.candleFitted ? 'candle' : next.fieldKit?.lamp ?? 'oil'
    tool.replaceChildren(new Option('Empty',''), ...access.gear.map(id=>new Option(tools[id],id)))
    tool.value = next.fieldKit?.tool ?? ''
    pin.replaceChildren(new Option('No pinned rumor',''),...quarryIds.map(id=>new Option(quarries[id].name,id)))
    pin.value = next.fieldKit?.pin ?? ''
    notes()
    host.querySelector('#kit-sets')!.replaceChildren(...kitSets(next).map(s => {
      const li = document.createElement('li')
      li.textContent = s.name + ' · ' + s.owned.length + '/3 · ' + s.effect + ' ' +
        (s.complete ? s.story : s.pieces.map(id=>quarries[id].prize + ' (' + quarries[id].name + ')').join(', '))
      return li
    }))
    fit.disabled = lamp.disabled = tool.disabled = pin.disabled = blocked || next.survey?.status === 'active' || next.contract?.status === 'active'
  }
}
