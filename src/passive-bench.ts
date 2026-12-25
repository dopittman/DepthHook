import { advancedPassives } from './advanced-passives.js'
import type { Profile } from './contract.js'
import { surveyStatLabels, type SurveyStat } from './build-gear.js'
import { allocatePassives, allPassiveBranches, passiveBudget, passiveEffects, passiveOrigin, allPassives as passives, frontierStudy, haulerRank } from './passives.js'

function describe(effects: Partial<Record<SurveyStat, number>>) {
  return (Object.keys(effects) as SurveyStat[]).map(key => {
    let value = effects[key]!, label = surveyStatLabels[key]
    if (key === 'reach') { value /= 10; label = 'm of line' }
    if (key === 'utilityCooldownReduction') { value /= 30; label = 's faster utility recovery' }
    const sign = value > 0 ? '+' : ''
    return sign + Number(value.toFixed(2)) + ' ' + label
  }).join(' · ')
}

export function mountPassiveBench(host: HTMLElement, commit: (update: (profile: Profile) => Profile) => void) {
  const budgetNote = document.createElement('p'), preview = document.createElement('p')
  budgetNote.id = 'passive-budget'
  preview.id = 'passive-preview'
  preview.setAttribute('role', 'status')
  host.append(budgetNote)
  let current: Profile | undefined, blocked = true, savedKey: string | undefined
  let draft: string[] = []
  const history: string[][] = []
  const controls = new Map<string, HTMLInputElement>()

  function edit(next: string[]) {
    history.push(draft)
    draft = next
    paint()
  }
  const advanced = new Set(advancedPassives.map(n=>n.id))
  for (const branch of allPassiveBranches) {
    const details = document.createElement('details'), summary = document.createElement('summary')
    details.className = 'settings'
    summary.style.minHeight = '44px'
    summary.textContent = branch
    details.append(summary)
    const list = document.createElement('ul')
    for (const node of passives.filter(p => p.branch === branch)) {
      const item = document.createElement('li'), label = document.createElement('label')
      const input = document.createElement('input'), hint = document.createElement('small')
      input.type = 'checkbox'
      input.id = 'passive-' + node.id
      hint.id = input.id + '-hint'
      input.setAttribute('aria-describedby', hint.id)
      const parents = node.requires.map(id => id === passiveOrigin.id ? passiveOrigin.name : passives.find(p => p.id === id)!.name)
      hint.textContent = describe(node.effects) + '. From ' + parents.join(' and ') + '.'
      label.append(input, node.name)
      item.append(label, hint)
      list.append(item)
      controls.set(node.id, input)
      input.onchange = () => {
        if (input.disabled) return
        edit(input.checked ? [...draft, node.id] : draft.filter(id => id !== node.id))
      }
    }
    details.append(list)
    host.append(details)
  }
  function button(id: string, caption: string) {
    const element = document.createElement('button')
    element.id = 'passive-' + id
    element.type = 'button'
    element.textContent = caption
    return element
  }
  const undo = button('undo', 'Undo'), respec = button('respec', 'Respec'), confirm = button('confirm', 'Confirm passives')
  const actions = document.createElement('div')
  actions.className = 'survey-actions'
  actions.append(undo, respec, confirm)
  host.append(preview, actions)
  undo.onclick = () => {
    const previous = history.pop()
    if (previous) { draft = previous; paint() }
  }
  respec.onclick = () => edit([])
  confirm.onclick = () => {
    const selected = draft.slice()
    commit(profile => allocatePassives(profile, selected))
  }

  function paint() {
    const budget = current ? passiveBudget(current) : 0
    const free = budget - draft.length
    const locked = blocked || !current || current.survey?.status === 'active' || current.contract?.status === 'active'
    const saved = current?.passives ?? []
    const changed = draft.length !== saved.length || draft.some(id => !saved.includes(id))
    budgetNote.textContent = (current ? 'Hauler rank ' + haulerRank(current) + ' · ' : '') + free + ' of ' + budget + ' points available.' +
      (budget < 9 ? ' Next point at ' + (10 + budget * 30) + ' total XP.' : '')
    for (const node of passives) {
      const input = controls.get(node.id)!
      input.checked = draft.includes(node.id)
      const requiredBySelection = passives.some(p => draft.includes(p.id) && p.requires.includes(node.id))
      const missingParent = node.requires.some(id => id !== passiveOrigin.id && !draft.includes(id))
      const unavailable = advanced.has(node.id) && (!current || !frontierStudy(current))
      input.closest('li')!.hidden = unavailable
      input.disabled = unavailable || locked || (input.checked ? requiredBySelection : free <= 0 || missingParent)
    }
    for (const branch of host.querySelectorAll('details.settings')) {
      (branch as HTMLDetailsElement).hidden = !branch.querySelector('li:not([hidden])')
    }
    const effects = describe(passiveEffects(draft))
    preview.textContent = (changed ? 'Preview' : 'Fitted passives') + (effects ? ' · ' + effects : ' · No points allocated.')
    undo.disabled = locked || !history.length
    respec.disabled = locked || !draft.length
    confirm.disabled = locked || !changed
  }

  return (profile: Profile | undefined, isBlocked: boolean) => {
    current = profile
    blocked = isBlocked
    const key = profile && JSON.stringify([passiveBudget(profile), profile.passives ?? []])
    if (savedKey !== key) {
      savedKey = key
      draft = [...profile?.passives ?? []]
      history.length = 0
    }
    paint()
  }
}
