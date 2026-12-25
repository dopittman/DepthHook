import type { Profile } from './contract.js'
import { configureAutoSalvage, affixSealed, honeAffix, setAffixSeal, craftingScrap, isItemLocked, rerollAffix, rerollCost, rollRange, salvageItems, salvageYield, setItemLock } from './crafting.js'
import { inventoryItems } from './token-exchange.js'

type Update = (p: Profile) => Profile

export function mountCraftingBench(host: HTMLElement, commit: (update: Update) => void) {
  host.innerHTML = `
    <p data-balance></p><button type="button" data-auto></button><p data-auto-rule></p><p data-empty>Bank a haul to bring gear to the bench.</p>
    <div data-tools>
      <label>Inspect item <select data-item></select></label><button type="button" data-lock></button>
      <label>Rolled affix <select data-affix></select></label>
      <p data-range></p><button type="button" data-reroll>Reroll affix</button>
      <button type="button" data-hone>Hone roll +1 · 3 Scrap</button><button type="button" data-seal></button>
      <button type="button" data-common>Select spare Common gear</button>
      <fieldset><legend>Salvage gear</legend><div data-items></div></fieldset>
      <button type="button" data-salvage>Salvage selected</button>
      <div data-review hidden><p data-prompt role="status"></p><button type="button" data-confirm>Confirm</button>
      <button type="button" data-cancel>Cancel</button></div>
    </div>`
  const get = <T extends HTMLElement>(name: string) => host.querySelector<T>('[data-' + name + ']')!
  const item = get<HTMLSelectElement>('item'), affix = get<HTMLSelectElement>('affix')
  const lock = get<HTMLButtonElement>('lock'), reroll = get<HTMLButtonElement>('reroll')
  const salvage = get<HTMLButtonElement>('salvage'), confirm = get<HTMLButtonElement>('confirm')
  const cancel = get<HTMLButtonElement>('cancel'), review = get('review')
  let profile: Profile | undefined, blocked = true, pending: Update | undefined
  let selected = new Set<string>()
  function clearReview() {
    review.hidden = true
    pending = undefined
  }
  function preview(text: string, action: Update) {
    if (!profile || blocked) return
    const revision = profile.revision
    get('prompt').textContent = text
    pending = current => current.revision === revision ? action(current) : current
    review.hidden = false
    confirm.focus()
  }
  function currentItem() {
    return profile && inventoryItems(profile).find(owned => owned.id === item.value)
  }
  function updateRolls() {
    clearReview()
    const target = currentItem()
    if (!profile || !target) return
    const previous = affix.value
    affix.replaceChildren(...target.affixes.map(roll => new Option(roll.id + ' · ' + roll.value, roll.id)))
    if (target.affixes.some(roll => roll.id === previous)) affix.value = previous
    if (!target.affixes.length) affix.add(new Option('No rolled affixes', ''))
    const range = rollRange(target, affix.value)
    const locked = isItemLocked(profile, target.id), equipped = profile.equipped[target.slot] === target.id
    const funds = craftingScrap(profile)
    lock.textContent = locked ? 'Unlock item' : 'Lock item'
    lock.disabled = item.disabled = blocked
    affix.disabled = blocked || !range
    reroll.disabled = blocked || !range || equipped || locked || funds < rerollCost
    const roll = target.affixes.find(roll => roll.id === affix.value)
    const sealed = affixSealed(profile, target.id, affix.value)
    const seal = get<HTMLButtonElement>('seal'), hone = get<HTMLButtonElement>('hone')
    seal.textContent = sealed ? 'Unseal affix' : 'Seal affix · 1 Scrap'
    seal.disabled = blocked || locked || equipped || !range || (!sealed && funds < 1)
    hone.disabled = blocked || locked || equipped || sealed || !range || !roll || roll.value >= range.max || funds < 3
    reroll.disabled ||= sealed
    const options = range ? 'Current roll ' + roll!.value + ' · possible rolls ' + range.min + '–' + range.max +
      ' · ' + rerollCost + ' Scrap.' : target.rarity === 'Unique' ? 'This unique has a fixed effect.' : 'This item has no rolled affixes.'
    get('range').textContent = [options, equipped ? 'Unequip to craft.' : locked ? 'Unlock to craft.' : ''].filter(Boolean).join(' ')
  }

  item.onchange = affix.onchange = updateRolls
  lock.onclick = () => {
    const target = currentItem()
    if (target && profile && !blocked) {
      const next = !isItemLocked(profile, target.id)
      clearReview()
      commit(current => setItemLock(current, target.id, next))
    }
  }
  reroll.onclick = () => {
    const target = currentItem()
    if (!target) return
    const id = affix.value, range = rollRange(target, id)
    if (range) preview('Spend ' + rerollCost + ' Scrap to reroll ' + id + ' on ' + target.name +
      '? Possible rolls ' + range.min + '–' + range.max + '.', current => rerollAffix(current, target.id, id))
  }
  get('seal').onclick = () => {
    const target = currentItem(), id = affix.value
    if (!target || !profile) return
    const sealing = !affixSealed(profile, target.id, id)
    preview(sealing ? 'Spend 1 Scrap to protect this roll?' : 'Remove the seal from this roll?',
      current => setAffixSeal(current,target.id,id,sealing))
  }
  get('hone').onclick = () => {
    const target = currentItem(), id = affix.value
    if (target) preview('Permanently improve ' + id + ' by 1 for 3 Scrap?', current => honeAffix(current,target.id,id))
  }
  get('auto').onclick = () => {
    if (!profile || blocked) return
    if (profile.crafting?.autoCommon) { commit(p=>configureAutoSalvage(p,false)); return }
    preview('Future duplicate Common fittings will become 2 Scrap at the bank. Keep the first of each base, every fitted or locked item, and all Magic and Unique gear. Enable this rule?',p=>configureAutoSalvage(p,true))
  }
  get('common').onclick = () => {
    if (!profile || blocked) return
    selected = new Set(inventoryItems(profile).filter(target => target.rarity === 'Common' &&
      profile!.equipped[target.slot] !== target.id && !isItemLocked(profile!,target.id)).map(target => target.id))
    const checks = Array.from(get('items').querySelectorAll('input'))
    for (const check of checks) check.checked = selected.has(check.value)
    clearReview()
    salvage.disabled = !selected.size
  }
  salvage.onclick = () => {
    if (!profile) return
    const targets = inventoryItems(profile).filter(target => selected.has(target.id))
    if (!targets.length) return
    const ids = targets.map(target => target.id)
    const gains = targets.reduce((sum, target) => sum + salvageYield(target), 0)
    preview('Dismantle ' + targets.map(target => target.name).join(', ') + ' for ' + gains + ' Scrap?',
      current => salvageItems(current, ids))
  }
  confirm.onclick = () => {
    const action = pending
    clearReview()
    if (action && !blocked) commit(action)
  }
  cancel.onclick = () => {
    clearReview()
    item.focus()
  }

  return (next: Profile | undefined, disabled: boolean) => {
    const unavailable = disabled || next?.survey?.status === 'active' || next?.contract?.status === 'active'
    if (profile !== next || blocked !== unavailable) clearReview()
    profile = next
    blocked = unavailable
    const items = next ? inventoryItems(next) : []
    const automatic = Boolean(next?.crafting?.autoCommon)
    const auto = get<HTMLButtonElement>('auto')
    auto.textContent = automatic ? 'Stop automatic salvage' : 'Preview automatic salvage'
    auto.disabled = blocked || !items.length
    get('auto-rule').textContent = automatic ? 'Active for future duplicate Common fittings. Kept gear stays in storage.' : ''
    get('balance').textContent = (next ? craftingScrap(next) : 0) + ' Scrap'
    get('empty').hidden = items.length > 0
    get('tools').hidden = items.length === 0
    if (!next || !items.length) {
      selected.clear()
      return
    }
    const previous = item.value
    item.replaceChildren(...items.map((target, index) => new Option((index + 1) + ' · ' + target.name, target.id)))
    if (items.some(target => target.id === previous)) item.value = previous
    updateRolls()
    selected = new Set(items.filter(target => selected.has(target.id) && next.equipped[target.slot] !== target.id &&
      !isItemLocked(next, target.id)).map(target => target.id))
    const fields = get('items')
    fields.replaceChildren()
    for (const [index, target] of items.entries()) {
      const label = document.createElement('label'), check = document.createElement('input')
      const reason = isItemLocked(next, target.id) ? 'locked' : next.equipped[target.slot] === target.id ? 'equipped' : ''
      check.type = 'checkbox'
      check.value = target.id
      check.checked = selected.has(target.id)
      check.disabled = blocked || Boolean(reason)
      label.append(check, (index + 1) + ' · ' + target.name + ' · ' + (reason || salvageYield(target) + ' Scrap'))
      fields.append(label)
      check.onchange = () => {
        clearReview()
        if (check.checked) selected.add(target.id)
        else selected.delete(target.id)
        salvage.disabled = blocked || selected.size === 0
      }
    }
    salvage.disabled = blocked || selected.size === 0
  }
}
