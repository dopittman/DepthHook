import type { Profile } from './contract.js'
import { craftingScrap, isItemLocked, rerollAffix, rerollCost, rollRange, salvageItems, salvageYield, setItemLock } from './crafting.js'
import { inventoryItems } from './token-exchange.js'

type Update = (p: Profile) => Profile

export function mountCraftingBench(host: HTMLElement, commit: (update: Update) => void) {
  host.innerHTML = `
    <p data-balance></p><p data-empty>Bank a haul to bring gear to the bench.</p>
    <div data-tools>
      <label>Inspect item <select data-item></select></label><button type="button" data-lock></button>
      <label>Rolled affix <select data-affix></select></label>
      <p data-range></p><button type="button" data-reroll>Reroll affix</button>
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
