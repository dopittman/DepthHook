import { controlHints } from './control-hints.js'
import { surveyUniques } from './build-gear.js'
import type { Profile } from './contract.js'
import type { DiveSnapshot } from './dive.js'
import { passiveBudget, haulerXP, frontierStudy } from './passives.js'
import { hunts } from './practice.js'
import { inventoryItems, tokenBalance, uniquePrice } from './token-exchange.js'
import { orderUnlocked } from './verge-orders.js'
import { forgeOpen, specimenId } from './town.js'
import { hasCandle, hasJaw, whiteEel } from './chase-items.js'

export const fieldEntries = [
  { id: 'wisp', name: hunts.wisp.label, kind: 'Wrestle', mass: 1, source: 'Upper fork, just west of the entrance.',
    clue: 'Light catch. Touch it to latch, then reel back along the chain.', drop: 'Wisp filament' },
  { id: 'gutfin', name: hunts.gutfin.label, kind: 'Wrestle', mass: 1.5, source: 'Lower bend of the western channel.',
    clue: 'Its fins flare before a thrash. Let go of the reel, then pull when the surge passes.', drop: 'Gutfin scales' },
  { id: 'shardback', name: hunts.shardback.label, kind: 'Pry', mass: 2, source: 'Eastern channel below Fork Landing.',
    clue: 'Circle under the shell, catch the plate and pull down. A piercing hook can latch directly.', drop: 'Shardback plates' },
  { id: 'ember-wisp', name: 'Ember Wisp', kind: 'Stalk', mass: 1, source: 'Western side pocket beside the Gutfin.',
    clue: 'Dim a fueled lantern. Ease in slowly or it will flee. A Hollow Core can take it as a second catch.', drop: 'Wisp filament and bonus XP' },
  { id: 'chain-eater', name: hunts['chain-eater'].label, kind: 'Chase', mass: 2, source: 'Chamber beyond the narrow throat. Start from Fork Landing for a shorter line.',
    clue: 'Touch it, then steer away along your chain. Turn back when it tires. After latching, release before it bites.', drop: 'Chain-Eater teeth, one boss token and the Jaw on first clear' },
  { id: whiteEel.id, name: 'White Eel', kind: 'Wrestle', mass: 1.5, source: 'Pool at the upper fork, then beneath its iron grate.',
    clue: 'Watch for the white flash. Open the grate with the Eater’s Jaw and return on another excursion to catch it.', drop: 'White Eel candle' },
] as const

export function journalCounts(profile: Profile) {
  const counts = new Map<string, number>()
  for (const reward of profile.rewards) {
    const id = specimenId(reward)
    counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return counts
}

export function openingDives(profile: Profile) {
  const runs = profile.survey ? [...profile.surveyHistory, profile.survey] : profile.surveyHistory
  const returns = runs.reduce((sum, run) => sum + run.captures.length + run.failures, 0)
  const banked = journalCounts(profile)
  const goals = [
    { title: 'Bring a Wisp around the upper fork for the first winch.', done: banked.has('wisp') },
    { title: 'Touch Fork Landing to open a Bell departure.', done: Boolean(profile.openMoorings?.length) },
    { title: 'Reach the rubble beneath the cracked seam and bring Odda to the winch or an open landing.', done: forgeOpen(profile) },
    { title: 'Haul a Shardback from the eastern channel for plates.', done: banked.has('shardback') },
    { title: 'Spend your first passive point.', done: Boolean(profile.passives?.length) },
    { title: 'Take the Rend Core to the cracked seam for a shortcut.', done: Boolean(profile.openPassage) },
    { title: 'Outrun the Chain-Eater, then bank it for a token.', done: banked.has('chain-eater') },
    { title: 'Bank a catch at Fork Landing to shorten the trip home.',
      done: runs.some(run => run.captures.some(catchRecord => catchRecord.bank === 'fork-landing')) },
    { title: 'Bring the Jaw to the iron grate beneath the pool at the fork.', done: profile.chase?.grateAfterHauls !== undefined },
    { title: 'Return after the first white flash and haul the White Eel for its candle.', done: hasCandle(profile) },
  ]
  return { returns, goals }
}

const lessons = [
  { title: 'Find the Drift Wisp', get text() { return 'Take Quick haul. Drag or use ' + controlHints().steer + ' to steer down the shaft, then west at the fork. Touch the Wisp to latch.' } },
  { title: 'Bring it around the corner', get text() { return 'Hold Reel or ' + controlHints().reel + '. The catch follows your chain back around the rock. Swing sideways if the load scrapes.' } },
  { title: 'Ease the strain', text: 'Release the reel as tension rises. Pull again after it falls. Keep pulling at the winch until resistance reaches zero.' },
  { title: 'Fit the first upgrade', text: 'Your first banked catch pays a Quickspool winch. Inspect the part, compare haul speed, then equip it for the next dive.' },
  { title: 'Try a second catch', text: 'Take another Quick haul to feel the new winch, or steer down the west channel for a Gutfin. Release when its fins flare.' },
  { title: 'Work the armored fork', text: 'Find Fork Landing east of the fork. Circle below the Shardback, catch its plate, then pull down. Try the Storm Core’s shock against a surge in practice.' },
  { title: 'Choose a passive', text: 'Open Passive skills in town. Ballast pulls harder, Crosscurrent steers faster and Sounding Line reaches farther. Preview a point, then confirm.' },
  { title: 'Earn a Chain-Eater token', text: 'Leave from Fork Landing and enter the deep chamber. Bait the pursuit, steer away, then latch when it tires. Bank the catch for a token and a repeatable hunt.' },
] as const

export function nessaLesson(profile: Profile) {
  const counts = journalCounts(profile)
  if (!counts.has('wisp') && !counts.has('ember-wisp')) return 0
  if (profile.rewards.length < 2) {
    if (!Object.values(profile.equipped).length && inventoryItems(profile).length) return 3
    return 4
  }
  const core = profile.buildLoadout?.core
  if (!counts.has('shardback') && !profile.priedShell && !profile.equipped.core && (!core || core === 'standard')) return 5
  if (!profile.passives?.length) return 6
  return counts.has('chain-eater') ? lessons.length : 7
}

export function nessaDiveCue(state: DiveSnapshot): string | undefined {
  if (state.phase === 'steering') {
    if (state.encounter && state.encounter.targetId !== 'wisp') return
    return state.encounter?.targetId === 'wisp' ? 'Nessa · Touch the Wisp to set the hook.' :
      'Nessa · Steer down the shaft, then left at the fork to find the Wisp.'
  }
  if (state.contact?.targetId !== 'wisp' || !state.capture) return
  if (state.phase === 'latched') return state.capture.tension >= 15 ?
    'Nessa · Let the tension fall, then reel again.' : 'Nessa · Hold Reel or ' + controlHints().reel + ' to bring the Wisp along your chain.'
  if (state.phase !== 'reeling') return
  if (state.capture.tension >= 40) return 'Nessa · Release the reel now to ease tension. Pull again when it falls.'
  if (state.route.length > 2) return 'Nessa · Keep pulling. The Wisp follows your line around the corner.'
  if (state.length < 1) return 'Nessa · At the winch, keep pulling until resistance reaches zero.'
  return 'Nessa · Follow your chain home. Release briefly to ease strain.'
}

type Unlock = { name: string, earned: number, goal: number, unit: string, hint: string }
export function nextUnlock(profile: Profile): Unlock | undefined {
  const tracks: Unlock[] = []
  if (!profile.rewards.length) tracks.push({ name: 'Quickspool winch', earned: 0, goal: 1, unit: 'haul', hint: 'Bank your first catch.' })
  if (!orderUnlocked(profile, 'elite')) tracks.push({ name: 'Ember hunt', earned: 0, goal: 1, unit: 'Wisp haul', hint: 'Bank a Wisp from the upper fork.' })
  if (!orderUnlocked(profile, 'boss')) tracks.push({ name: 'Chain-Eater hunt', earned: 0, goal: 1, unit: 'boss haul', hint: 'Bank the Chain-Eater from the deep chamber.' })
  const points = passiveBudget(profile)
  if (points < (frontierStudy(profile) ? 40 : 9)) {
    const xp = haulerXP(profile)
    tracks.push({ name: 'Passive point ' + (points + 1), earned: xp, goal: 10 + points * 30,
      unit: 'XP', hint: 'Every banked catch pays XP.' })
  }
  if ((profile.exchanges?.length ?? 0) < surveyUniques.length) {
    tracks.push({ name: 'Boss unique exchange', earned: Math.min(uniquePrice, tokenBalance(profile)),
      goal: uniquePrice, unit: 'tokens', hint: 'Each Chain-Eater haul pays one token. Redeem them in town.' })
  }
  if (!hasCandle(profile) && (profile.chase?.sighting || hasJaw(profile))) {
    const steps = Number(Boolean(profile.chase?.sighting)) + Number(hasJaw(profile)) + Number(profile.chase?.grateAfterHauls !== undefined)
    const hint = !profile.chase?.sighting ? 'Look for a white flash at the fork.' : !hasJaw(profile) ? 'Bank the Chain-Eater for its Jaw.' :
      profile.chase.grateAfterHauls === undefined ? 'Open the iron grate with the Jaw.' : 'On a later excursion, haul the White Eel through the grate.'
    tracks.push({ name: 'White Eel candle', earned: steps, goal: 4, unit: 'steps', hint })
  }
  return tracks.sort((a, b) => b.earned / b.goal - a.earned / a.goal)[0]
}

export function mountFieldGuide(host: HTMLElement, commit: (update: (profile: Profile) => Profile) => void) {
  const heading = document.createElement('h3'), words = document.createElement('p')
  heading.id = 'nessa-title'
  words.id = 'nessa-lesson'
  const buttons = document.createElement('div')
  buttons.className = 'survey-actions'
  function action(id: string, text: string) {
    const button = document.createElement('button')
    button.type = 'button'
    button.id = 'nessa-' + id
    button.textContent = text
    buttons.append(button)
    return button
  }
  const back = action('back', 'Previous lesson'), next = action('next', 'Next lesson')
  const dismiss = action('dismiss', 'Dismiss tutorial'), replay = action('replay', 'Replay tutorial')
  const unlock = document.createElement('p'), meter = document.createElement('progress')
  unlock.id = 'closest-unlock'
  meter.setAttribute('aria-labelledby', unlock.id)
  const journal = document.createElement('details'), summary = document.createElement('summary')
  summary.textContent = 'Verge bestiary'
  journal.className = 'settings'
  journal.append(summary)
  const entries = fieldEntries.map(entry => {
    const detail = document.createElement('details'), title = document.createElement('summary')
    const source = document.createElement('p'), behavior = document.createElement('p'), loot = document.createElement('p')
    source.textContent = entry.source
    behavior.textContent = entry.kind + ' · Mass ' + entry.mass + '. ' + entry.clue
    loot.textContent = 'Haul · ' + entry.drop
    detail.append(title, source, behavior, loot)
    if (entry.id === 'chain-eater') {
      const uniques = document.createElement('p')
      uniques.textContent = 'After the first guaranteed winch, boss hauls have a 10% chance to drop a unique. ' +
        'Choose one for ' + uniquePrice + ' tokens in town. ' + surveyUniques.map(part => part.name).join(' · ')
      detail.append(uniques)
    }
    journal.append(detail)
    return title
  })
  const log = document.createElement('details'), logTitle = document.createElement('summary'), goals = document.createElement('ol')
  log.className = 'settings'
  log.append(logTitle, goals)
  host.append(heading, words, buttons, unlock, meter, journal, log)
  let profile: Profile | undefined, blocked = true, manual: number | undefined
  function paint() {
    if (!profile) return
    const hidden = profile.tutorial === 'dismissed'
    const step = manual ?? nessaLesson(profile)
    const lesson = lessons[step]
    heading.hidden = words.hidden = hidden || !lesson
    heading.textContent = lesson ? 'Nessa · ' + lesson.title : ''
    words.textContent = lesson?.text ?? ''
    back.hidden = next.hidden = dismiss.hidden = hidden || !lesson
    replay.hidden = !hidden && Boolean(lesson) && step === 0
    back.disabled = blocked || step === 0
    next.disabled = blocked || step >= lessons.length - 1
    replay.disabled = dismiss.disabled = blocked
    const near = nextUnlock(profile)
    unlock.hidden = meter.hidden = !near
    if (near) {
      unlock.textContent = 'Closest unlock · ' + near.name + ' · ' + near.earned + '/' + near.goal + ' ' + near.unit + '. ' + near.hint
      meter.max = near.goal
      meter.value = near.earned
    }
    const banked = journalCounts(profile)
    entries.forEach((title, i) => {
      const entry = fieldEntries[i], count = banked.get(entry.id) ?? 0
      const seen = entry.id === whiteEel.id && profile?.chase?.sighting
      title.textContent = entry.name + ' · ' + (count ? count + ' banked' : seen ? 'Sighted' : 'Unbanked')
    })
    const early = openingDives(profile)
    logTitle.textContent = 'First ten dives · ' + early.returns + ' survey ' + (early.returns === 1 ? 'return' : 'returns')
    goals.replaceChildren(...early.goals.map(goal => {
      const row = document.createElement('li')
      row.textContent = (goal.done ? 'Done · ' : '') + goal.title
      return row
    }))
  }
  back.onclick = () => { if (profile) { manual = Math.max(0, (manual ?? nessaLesson(profile)) - 1); paint() } }
  next.onclick = () => { if (profile) { manual = Math.min(lessons.length - 1, (manual ?? nessaLesson(profile)) + 1); paint() } }
  dismiss.onclick = () => { manual = undefined; commit(p => ({ ...p, tutorial: 'dismissed' })) }
  replay.onclick = () => {
    manual = 0
    if (profile?.tutorial === 'dismissed') commit(p => { const next = { ...p }; delete next.tutorial; return next })
    else paint()
  }
  return (latest: Profile | undefined, isBlocked: boolean, view: string) => {
    if (profile?.rewards.length !== latest?.rewards.length) manual = undefined
    profile = latest
    blocked = isBlocked
    host.hidden = !profile || view === 'dive'
    if (!host.hidden) paint()
  }
}
