import type { Profile } from './contract.js'
import { hunts } from './practice.js'
import type { Reward } from './rewards.js'
import { assignCatch, forgeOpen, researchNote, setTownPreference, squareReturns, townScrap,
  unassignedCatches, type Recipient } from './town.js'

function specimenName(reward: Reward) {
  const source = reward.item.provenance
  if (source.targetId === 'white-eel') return 'White Eel'
  return source.targetId === 'ember-wisp' ? 'Ember Wisp' : hunts[source.species].label
}

export function mountTownBench(host: HTMLElement, commit: (update: (profile: Profile) => Profile) => void) {
  const title = document.createElement('h3'), arrival = document.createElement('p')
  title.textContent = 'The winch square'
  arrival.id = 'town-return'
  host.append(title, arrival)
  const people = document.createElement('div')
  people.id = 'town-residents'
  function resident(name: string, role: string) {
    const person = document.createElement('details'), label = document.createElement('summary'), line = document.createElement('p')
    person.className = 'settings'
    person.id = 'town-' + name.toLowerCase()
    label.textContent = name + ' · ' + role
    person.append(label, line)
    people.append(person)
    return line
  }
  const nessa = resident('Nessa', 'Quartermaster'), ree = resident('Ree', 'Archivist'), odda = resident('Odda', 'Chainwright')
  const notes = document.createElement('ul')
  ree.after(notes)
  const rubble = document.createElement('p')
  rubble.id = 'town-rubble'
  rubble.textContent = 'A hammer answers from the foot of the cracked seam. Free Odda at the rubble and steer back to the winch or an open landing to open the forge.'
  host.append(people, rubble)

  function select(parent: HTMLElement, id: string, title: string) {
    const label = document.createElement('label'), control = document.createElement('select')
    label.htmlFor = control.id = 'town-' + id
    label.textContent = title
    parent.append(label, control)
    return control
  }
  const choice = document.createElement('fieldset'), legend = document.createElement('legend')
  legend.textContent = 'Who gets the catch?'
  choice.id = 'town-choice'
  choice.append(legend)
  const specimen = select(choice, 'specimen', 'Banked specimen')
  const recipient = select(choice, 'recipient', 'Give to')
  recipient.add(new Option('Nessa · Sell for 1 Scrap', 'nessa'))
  recipient.add(new Option('Ree · Study a field note', 'ree'))
  const give = document.createElement('button'), ownership = document.createElement('small')
  give.id = 'town-give'
  give.type = 'button'
  give.textContent = 'Give specimen'
  ownership.textContent = 'Your equipment drop stays in your inventory.'
  choice.append(give, ownership)
  const settings = document.createElement('details'), summary = document.createElement('summary')
  settings.className = 'settings'
  summary.textContent = 'Repeat catches'
  settings.append(summary)
  const preference = select(settings, 'preference', 'Ordinary repeat hauls')
  preference.replaceChildren(new Option('Ask each time', 'ask'), new Option('Sell with Nessa', 'nessa'), new Option('Study with Ree', 'ree'))
  const explanation = document.createElement('p')
  explanation.textContent = 'First specimens, boss hauls and unique drops always wait for your choice.'
  settings.append(explanation)
  host.append(choice, settings)
  give.onclick = () => {
    const id = specimen.value, to = recipient.value as Recipient
    commit(profile => assignCatch(profile, id, to))
  }
  preference.onchange = () => {
    const to = preference.value as Recipient | 'ask'
    commit(profile => setTownPreference(profile, to))
  }
  return (profile: Profile | undefined, blocked: boolean, view: string) => {
    host.hidden = !profile || !['workshop', 'breach', 'inspector', 'failure'].includes(view)
    if (host.hidden || !profile) return
    const report = squareReturns(profile)
    arrival.textContent = (report.total ? 'Return ' + report.total + ' · ' : '') + report.text
    const rescued = forgeOpen(profile)
    rubble.hidden = rescued
    odda.parentElement!.hidden = !rescued
    odda.textContent = '“See that twist in the link? Nobody in this town taught me that.” Odda has lit the forge for salvage and rerolls.'
    const gifts = profile.town?.gifts ?? []
    const credits = townScrap(profile)
    nessa.textContent = credits ? '“The stall paid up. Take your cut.” ' + credits + ' sold · ' + credits + ' Scrap earned.' :
      '“Set it on the scales. There’s a buyer for everything with fins.” Nessa pays 1 Scrap for each catch.'
    const studies = gifts.filter(gift => gift.to === 'ree')
    ree.textContent = studies.length ? '“Here, look under the plate.” ' + studies.length + ' studied.' :
      '“Bring it back whole. Even the underside of a scale tells us where it swam.” Ree keeps field notes on donated specimens.'
    const rewards = new Map(profile.rewards.map(r => [r.transactionId, r]))
    const discoveries = new Map<string, string>()
    for (const gift of studies) {
      const specimen = rewards.get(gift.transactionId)!
      discoveries.set(specimenName(specimen), researchNote(specimen))
    }
    notes.replaceChildren(...Array.from(discoveries, ([name, clue]) => {
      const line = document.createElement('li')
      line.textContent = name + ' · ' + clue
      return line
    }))
    const waiting = unassignedCatches(profile), previous = specimen.value
    choice.hidden = !waiting.length
    choice.disabled = preference.disabled = blocked
    if (waiting.length) {
      specimen.replaceChildren(...waiting.map(reward => new Option(specimenName(reward) + ' · ' + reward.item.provenance.attemptId, reward.transactionId)))
      specimen.value = waiting.some(r => r.transactionId === previous) ? previous : waiting.at(-1)!.transactionId
    }
    preference.value = profile.town?.preference ?? 'ask'
  }
}
