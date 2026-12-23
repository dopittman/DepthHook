import { createRun } from './run.js';
import { fixture, reelFixture } from './fixture.js';
import { isTerminal, starterTuning, type EncounterTuning, type GameCommand, type Snapshot } from './domain.js';
import { hunts, practiceParts, starterRig, practiceEncounter, type HuntId, type PracticeRig } from './practice.js';

import { mountContract } from './contract-panel.js';
import { startFrames } from './platform.js';
import { mountRenderer, renderPose } from './renderer.js';
import { mountRigAudio } from './rig-audio.js';
import { downloadTrace } from './trace.js';
const shaft = document.querySelector<HTMLElement>('#shaft')!;
const phase = document.querySelector<HTMLElement>('#phase')!;
const tick = document.querySelector<HTMLElement>('#tick')!;
const result = document.querySelector<HTMLOutputElement>('output')!;
const replay = document.querySelector<HTMLButtonElement>('[data-testid="replay"]')!;
const replayReel = document.querySelector<HTMLButtonElement>('[data-testid="replay-reel"]')!;
const saveTrace = document.querySelector<HTMLButtonElement>('[data-testid="save-trace"]')!;
const reel = document.querySelector<HTMLButtonElement>('[data-testid="reel"]')!;
const distance = document.querySelector<HTMLElement>('#distance')!;
const resistance = document.querySelector<HTMLElement>('#resistance')!;
const tension = document.querySelector<HTMLElement>('#tension')!;
const integrity = document.querySelector<HTMLElement>('#integrity')!;
const abort = document.querySelector<HTMLButtonElement>('[data-testid="abort"]')!;
const pause = document.querySelector<HTMLButtonElement>('[data-testid="pause"]')!;
const cast = document.querySelector<HTMLButtonElement>('[data-testid="cast"]')!;
const toggleMode = document.querySelector<HTMLInputElement>('[data-testid="reel-toggle"]')!;
const aimTarget = document.querySelector<HTMLSelectElement>('#aim-target')!;
const practice = document.querySelector<HTMLFieldSetElement>('#practice')!;
const hunt = document.querySelector<HTMLSelectElement>('#hunt')!;
const hint = document.querySelector<HTMLElement>('#hunt-hint')!;
const threat = document.querySelector<HTMLElement>('#threat')!;
const drawAudio = mountRigAudio(document.querySelector<HTMLInputElement>('#rig-sounds')!);
const rig: PracticeRig = { ...starterRig };
const slots = (['hook', 'chain', 'winch'] as const).map(slot => {
  const select = document.querySelector<HTMLSelectElement>('#' + slot)!;
  const effect = document.querySelector<HTMLElement>('#' + slot + '-effect')!;
  for (const part of practiceParts[slot]) select.add(new Option(part.label, part.id));
  return { slot, select, effect };
});
for (const [id, entry] of Object.entries(hunts)) hunt.add(new Option(entry.label, id));
let run = createRun(fixture.seed, []);
let state = run.snapshot();
let initialTargets = state.targets;
function updateAimTargets() {
  const selectedId = aimTarget.value;
  initialTargets = [...state.targets].sort((a, b) => a.y - b.y);
  aimTarget.replaceChildren(...initialTargets.map(t => new Option(t.id.replaceAll('-', ' '), t.id)));
  if (initialTargets.some(t => t.id === selectedId)) aimTarget.value = selectedId;
}
function readPractice() {
  const id = hunt.value as HuntId;
  hint.textContent = hunts[id].hint;
  for (const { slot, select, effect } of slots) {
    rig[slot] = select.value;
    effect.textContent = practiceParts[slot].find(part => part.id === select.value)!.effect;
  }
  return practiceEncounter(id, rig);
}
function readSavedRig(savedRig: PracticeRig) {
  for (const { slot, select } of slots) select.value = savedRig[slot];
  return readPractice();
}
let tuning = readPractice();
let activeSeed = fixture.seed;
let activeEncounter: EncounterTuning = {};
updateAimTargets();
let stopFrames: (() => void) | undefined;
let commandsInUse: GameCommand[] = [];
let fromRecording = false;
let paused = false;
let abortPending = false;
let castPointer: number | null = null;
let focusReelOnLatch = false;
let reelInput: number | string | null = null;
const selector = document.querySelector<HTMLSelectElement>('#renderer')!;
const route = new URLSearchParams(location.search);
const contractMode = route.get('mode') === 'contract';
let contract: ReturnType<typeof mountContract> | undefined;
const choice = route.get('renderer') === 'pixi' ? 'pixi' : 'phaser';
selector.value = choice;
selector.onchange = () => { route.set('renderer', selector.value); location.search = route.toString(); };
const renderer = await mountRenderer(choice, shaft).catch(error => {
  result.value = 'Renderer unavailable. Try switching renderer.';
  throw error;
});
const outcomes: Partial<Record<Snapshot['phase'], string>> = {
  hauled: 'Hauled to the surface.',
  broken: 'Chain broke. Integrity depleted.',
  aborted: 'Cast aborted.',
  escaped: 'Target escaped beyond chain reach.',
  deflected: 'Hook deflected by armor.',
  missed: 'No contact.',
};

function canCast(s: Snapshot) {
  if (contractMode) return Boolean(contract?.canCast() && s.phase === 'ready' && !commandsInUse.length);
  return (s.phase === 'ready' && commandsInUse.length === 0) || isTerminal(s.phase);
}

function captureMessage(s: Snapshot) {
  const outcome = outcomes[s.phase];
  if (outcome) return contractMode ? outcome : outcome + ' Cast again when ready.';
  if (s.contact) {
    const messages = [`${s.contact.targetId} · tick ${s.contact.tick}`];
    if (s.capture?.distance === 0 && s.capture.resistance > 0) messages.push('Resistance remains');
    if (s.capture && s.capture.tension > (activeEncounter.safeTension ?? starterTuning.safeTension)) messages.push('High tension — release to relieve strain');
    return messages.join(' · ');
  }
  return s.phase === 'casting' ? 'Cast in flight' : 'Awaiting cast';
}
function render(s: Snapshot) {
  const frame = run.renderFrame();
  renderer.draw(renderPose(s, frame.previous, frame.fraction));
  drawAudio(s, paused);
  tick.textContent = String(s.tick);
  saveTrace.disabled = s.tick === 0;
  phase.textContent = s.phase;
  distance.textContent = s.capture?.distance.toFixed(1) ?? '—';
  resistance.textContent = s.capture?.resistance.toFixed(1) ?? '—';
  tension.textContent = s.capture?.tension.toFixed(1) ?? '—';
  integrity.textContent = s.capture?.integrity.toFixed(1) ?? '—';
  const canReel = s.phase === 'latched' || s.phase === 'reeling';
  const playingRecording = fromRecording && run.isActive();
  if (!canReel) reelInput = null;
  abort.disabled = playingRecording || abortPending || (!canReel && s.phase !== 'casting');
  pause.disabled = playingRecording || abortPending || !canReel;
  const pauseLabel = paused ? 'Resume' : 'Pause';
  if (pause.textContent !== pauseLabel) pause.textContent = pauseLabel;
  replay.disabled = replayReel.disabled = paused || abortPending || (!fromRecording && !canCast(s));
  cast.disabled = !canCast(s);
  aimTarget.disabled = cast.disabled;
  practice.disabled = contractMode ? !contract?.canConfigure() : cast.disabled;
  if (contractMode) {
    contract?.syncControls();
    const lock = !contract?.canSetPreferences() || s.phase === 'casting' || canReel;
    toggleMode.disabled = lock;
    document.querySelector<HTMLInputElement>('#rig-sounds')!.disabled = lock;
  }
  const cue = s.threat;
  threat.hidden = !cue;
  const threatLabel = cue ? `${cue.stage === 'warning' ? 'Incoming' : 'Active'} · ${cue.label}${cue.bossPhase === 2 ? ' · Phase 2' : ''}` : '';
  if (threat.textContent !== threatLabel) threat.textContent = threatLabel;
  reel.disabled = paused || abortPending || playingRecording || !canReel;
  reel.setAttribute('aria-pressed', String(!paused && s.phase === 'reeling'));
  const reelLabel = toggleMode.checked ? (s.phase === 'reeling' ? 'Stop reeling' : 'Start reeling') : 'Hold to reel';
  if (reel.textContent !== reelLabel) reel.textContent = reelLabel;
  const message = paused ? 'Cast paused.' : captureMessage(s);
  if (result.value !== message) result.value = message;
}

function advance(elapsedMs: number) {
  state = run.advance(elapsedMs);
  if (isTerminal(state.phase)) abortPending = false;
  const active = run.isActive();
  if (!active) {
    stopFrames = undefined;
  }
  render(state);
  if (focusReelOnLatch && (state.phase === 'latched' || state.phase === 'reeling')) {
    focusReelOnLatch = false;
    if (document.activeElement === document.body || document.activeElement === cast) reel.focus();
  }
  contract?.settle(state);
  return active;
}

function start(seed: number, commands: readonly GameCommand[], recording = false, encounter: EncounterTuning = tuning) {
  stopFrames?.();
  paused = false;
  abortPending = false;
  focusReelOnLatch = false;
  castPointer = null;
  reelInput = null;
  commandsInUse = [...commands];
  fromRecording = recording;
  activeSeed = seed;
  activeEncounter = encounter;
  run = createRun(seed, commands, encounter);
  state = run.snapshot();
  updateAimTargets();
  render(state);
  stopFrames = commands.length ? startFrames(advance) : undefined;
}

Object.defineProperty(window, 'gravehookEvents', { get: () => run.events() });
Object.defineProperty(window, 'gravehookSnapshot', { get: () => structuredClone(state) });
function playRecording(recording: typeof fixture) {
  hunt.value = 'wisp';
  for (const { slot, select } of slots) select.value = starterRig[slot];
  tuning = readPractice();
  start(recording.seed, recording.commands, true, recording.encounter ?? {});
}
replay.addEventListener('click', () => playRecording(fixture));
replayReel.addEventListener('click', () => playRecording(reelFixture));
saveTrace.addEventListener('click', () => downloadTrace(activeSeed, commandsInUse, activeEncounter, state.tick));
practice.addEventListener('change', () => {
  if (practice.disabled) return;
  tuning = readPractice();
  start(fixture.seed, []);
});
cast.addEventListener('click', event => {
  const target = initialTargets.find(target => target.id === aimTarget.value);
  if (target && canCast(state)) {
    start(contractMode ? activeSeed : fixture.seed, [{ tick: 1, type: 'cast', aim: { x: target.x, y: target.y } }]);
    focusReelOnLatch = contractMode && event.detail === 0;
  }
});

function aimAt(event: PointerEvent) {
  const bounds = shaft.getBoundingClientRect();
  const x = (event.clientX - bounds.left) * 360 / bounds.width;
  const y = (event.clientY - bounds.top) * 560 / bounds.height;
  return x >= 0 && x <= 360 && y >= 0 && y <= 560 ? {x, y} : null;
}

shaft.addEventListener('pointerdown', event => {
  if (!canCast(state) || castPointer !== null || !event.isPrimary || event.button !== 0 || !aimAt(event)) return;
  castPointer = event.pointerId;
  shaft.setPointerCapture(castPointer);
});
shaft.addEventListener('pointerup', event => {
  if (castPointer !== event.pointerId) return;
  castPointer = null;
  const aim = aimAt(event);
  if (aim && canCast(state) && (aim.x !== 180 || aim.y !== 30)) {
    start(contractMode ? activeSeed : fixture.seed, [{ tick: 1, type: 'cast', aim }]);
  }
});
function cancel(event: PointerEvent) {
  if (event.pointerId === castPointer) castPointer = null;
}
shaft.addEventListener('pointercancel', cancel);
shaft.addEventListener('lostpointercapture', cancel);

function queueAction(type: 'reel-start' | 'reel-stop' | 'abort') {
  fromRecording = false;
  const command = { type, tick: state.tick + 1 };
  run.enqueue(command);
  commandsInUse.push(command);
  if (!paused) stopFrames ??= startFrames(advance);
}

function beginReel(input: number | string) {
  if (reel.disabled || reelInput !== null) return false;
  reelInput = input;
  queueAction('reel-start');
  return true;
}

function releaseReel() {
  if (reelInput === null) return;
  reelInput = null;
  queueAction('reel-stop');
}

pause.addEventListener('click', () => {
  if (pause.disabled) return;
  paused = !paused;
  if (paused) {
    stopFrames?.();
    stopFrames = undefined;
    releaseReel();
  } else if (run.isActive()) {
    stopFrames = startFrames(advance);
  }
  render(state);
});

reel.addEventListener('pointerdown', event => {
  if (!toggleMode.checked && event.isPrimary && event.button === 0 && beginReel(event.pointerId)) {
    reel.setPointerCapture(event.pointerId);
  }
});
function endPointer(event: PointerEvent) {
  if (event.pointerId === reelInput) releaseReel();
}
reel.addEventListener('pointerup', endPointer);
reel.addEventListener('pointercancel', endPointer);
reel.addEventListener('lostpointercapture', endPointer);
reel.addEventListener('keydown', event => {
  if (event.key !== ' ' && event.key !== 'Enter') return;
  if (toggleMode.checked) {
    if (event.repeat) event.preventDefault();
    return;
  }
  event.preventDefault();
  if (!event.repeat) beginReel(event.key);
});
reel.addEventListener('keyup', event => {
  if (event.key !== reelInput) return;
  event.preventDefault();
  releaseReel();
});
reel.addEventListener('blur', releaseReel);
reel.addEventListener('click', () => {
  if (!toggleMode.checked) return;
  if (reelInput === 'toggle') releaseReel();
  else beginReel('toggle');
});
toggleMode.addEventListener('change', () => {
  releaseReel();
  render(state);
});
function abortCast() {
  castPointer = null;
  if (abort.disabled) return;
  paused = false;
  abortPending = true;
  reelInput = null;
  queueAction('abort');
  render(state);
}
abort.addEventListener('click', abortCast);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !event.repeat && (castPointer !== null || !abort.disabled)) {
    event.preventDefault();
    abortCast();
  }
});
function cancelInputs() {
  castPointer = null;
  releaseReel();
}
window.addEventListener('blur', cancelInputs);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) cancelInputs();
});
if (contractMode) {
  hunt.disabled = true;
  document.querySelector<HTMLElement>('#recordings')!.hidden = true;
  contract = mountContract({
    rig: () => ({ ...rig }),
    atSurface: () => (state.phase === 'ready' && !commandsInUse.length) || isTerminal(state.phase),
    restoreRig(savedRig) {
      tuning = readSavedRig(savedRig);
      start(fixture.seed, []);
    },
    prepare(species, frozenRig, seed, encounter) {
      hunt.value = species;
      readSavedRig(frozenRig);
      tuning = encounter;
      start(seed, []);
    },
    stop() { start(activeSeed, []); },
    refresh() { render(state); },
  });
  await contract.load();
}
render(state);

Object.defineProperty(window, 'gravehookCommands', { get: () => structuredClone(commandsInUse) });
