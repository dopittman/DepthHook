import { inventoryItems } from './token-exchange.js'
import { buildChoices, buildPartName, buildPresets, buildSlots, starterBuildLoadout, type BuildSlot } from './build-gear.js'
import { equipItem, type Profile } from './contract.js'
import { practiceParts, starterRig } from './practice.js'
import { describeItem } from './rewards.js'

export function mountBuildBench(change: (update: (profile: Profile) => Profile) => void) {
  const bench = document.getElementById('build-bench')!
  const preset = document.getElementById('build-preset') as HTMLSelectElement
  const fields = document.getElementById('build-slots') as HTMLFieldSetElement
  const description = document.getElementById('build-description')!
  const custom = new Option('Custom rig', '')
  custom.disabled = true
  preset.replaceChildren(custom, ...buildPresets.map(p => new Option(p.name, p.id)))
  const controls = buildSlots.map(slot => {
    const label = document.createElement('label')
    const caption = slot[0].toUpperCase() + slot.slice(1)
    const select = document.createElement('select')
    select.id = 'build-' + slot
    const hint = document.createElement('small')
    hint.id = select.id + '-hint'
    select.setAttribute('aria-describedby', hint.id)
    label.htmlFor = select.id
    label.append(caption, select)
    const field = document.createElement('div')
    field.append(label, hint)
    fields.append(field)
    select.onchange = () => {
      const value = select.value
      change(profile => {
        const item = inventoryItems(profile).find(item => item.id === value)
        if (item) return equipItem(profile, item.id)
        const equipped = { ...profile.equipped }
        delete equipped[slot]
        return { ...profile, equipped, buildLoadout: { ...starterBuildLoadout(), ...profile.buildLoadout, [slot]: value } }
      })
    }
    return { slot, select, hint }
  })
  preset.onchange = () => {
    const selected = buildPresets.find(p => p.id === preset.value)
    if (selected) change(profile => ({ ...profile, equipped: {}, buildLoadout: { ...selected.loadout } }))
  }
  return (profile: Profile | undefined, visible: boolean, blocked: boolean) => {
    bench.hidden = !visible
    if (!profile || !visible) return
    fields.disabled = preset.disabled = blocked
    const loadout = profile.buildLoadout ?? starterBuildLoadout()
    const matching = buildPresets.find(p => buildSlots.every(slot => p.loadout[slot] === loadout[slot]))
    preset.value = Object.keys(profile.equipped).length ? '' : matching?.id ?? ''
    description.textContent = preset.value ? matching!.description : 'Your fitted parts set the rig’s handling. The core supplies its utility.'
    for (const { slot, select, hint } of controls) {
      const acquired = inventoryItems(profile).filter(item => item.slot === slot)
      const loans = buildChoices(slot)
      const rig = profile.workshopRig ?? starterRig
      const fallback = slot === 'core' || slot === 'relic' ? 'Empty slot' :
        practiceParts[slot].find(part => part.id === rig[slot])!.label
      select.replaceChildren(...loans.map(part => new Option(part.id === 'standard' ? fallback : part.name, part.id)),
        ...acquired.map(item => new Option(item.name + ' · ' + item.rarity, item.id)))
      select.value = profile.equipped[slot] ?? loadout[slot]
      const worn = acquired.find(item => item.id === select.value)
      hint.textContent = worn ? describeItem(worn) : loans.find(part => part.id === select.value)?.description ?? ''
    }
  }
}

export function fittedPartName(profile: Profile, slot: BuildSlot) {
  const id = (profile.survey?.status === 'active' ? profile.survey.loadout : profile.buildLoadout)?.[slot]
  return id && id !== 'standard' ? buildPartName(id) : undefined
}
