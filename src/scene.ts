import { createRun } from './run.js';
import { fixture, reelFixture } from './fixture.js';
import type { GameCommand, Snapshot } from './domain.js';

import { startFrames } from './platform.js';
import { mountRenderer } from './renderer.js';
const shaft = document.querySelector<HTMLElement>('#shaft')!;
const phase = document.querySelector<HTMLElement>('#phase')!;
const tick = document.querySelector<HTMLElement>('#tick')!;
const result = document.querySelector<HTMLOutputElement>('output')!;
const replay = document.querySelector<HTMLButtonElement>('[data-testid="replay"]')!;
const replayReel = document.querySelector<HTMLButtonElement>('[data-testid="replay-reel"]')!;
const reel = document.querySelector<HTMLButtonElement>('[data-testid="reel"]')!;
const distance = document.querySelector<HTMLElement>('#distance')!;
const resistance = document.querySelector<HTMLElement>('#resistance')!;
const tension = document.querySelector<HTMLElement>('#tension')!;
let run = createRun(fixture.seed, []);
let state = run.snapshot();
let stopFrames: (() => void) | undefined;
let commandsInUse: GameCommand[] = [];
let playingRecording = false;
let castPointer: number | null = null;
let reelInput: number | string | null = null;
const selector = document.querySelector<HTMLSelectElement>('#renderer')!;
const choice = new URLSearchParams(location.search).get('renderer') === 'pixi' ? 'pixi' : 'phaser';
selector.value = choice;
selector.onchange = () => { location.search = '?renderer=' + selector.value; };
const renderer = await mountRenderer(choice, shaft).catch(error => {
  result.value = 'Renderer unavailable. Try switching renderer.';
  throw error;
});
function render(s: Snapshot) {
  renderer.draw(s);
  tick.textContent = String(s.tick);
  phase.textContent = s.phase;
  distance.textContent = s.capture?.distance.toFixed(1) ?? '—';
  resistance.textContent = s.capture?.resistance.toFixed(1) ?? '—';
  tension.textContent = s.capture?.tension.toFixed(1) ?? '—';
  reel.disabled = playingRecording || (s.phase !== 'latched' && s.phase !== 'reeling');
  reel.setAttribute('aria-pressed', String(s.phase === 'reeling'));
  const message = s.contact ? `${s.contact.targetId} · tick ${s.contact.tick}`
    : s.phase === 'missed' ? 'No contact' : s.phase === 'casting' ? 'Cast in flight' : 'Awaiting cast';
  if (result.value !== message) result.value = message;
}

function advance(elapsedMs: number) {
  state = run.advance(elapsedMs);
  const active = run.isActive();
  if (!active) {
    stopFrames = undefined;
    playingRecording = false;
  }
  render(state);
  return active;
}

function start(seed: number, commands: readonly GameCommand[], recording = false) {
  stopFrames?.();
  castPointer = null;
  reelInput = null;
  commandsInUse = [...commands];
  playingRecording = recording;
  run = createRun(seed, commands);
  state = run.snapshot();
  render(state);
  stopFrames = startFrames(advance);
}

Object.defineProperty(window, 'gravehookEvents', { get: () => run.events() });
Object.defineProperty(window, 'gravehookSnapshot', { get: () => structuredClone(state) });
replay.addEventListener('click', () => start(fixture.seed, fixture.commands, true));
replayReel.addEventListener('click', () => start(reelFixture.seed, reelFixture.commands, true));

function aimAt(event: PointerEvent) {
  const bounds = shaft.getBoundingClientRect();
  const x = (event.clientX - bounds.left) * 360 / bounds.width;
  const y = (event.clientY - bounds.top) * 560 / bounds.height;
  return x >= 0 && x <= 360 && y >= 0 && y <= 560 ? {x, y} : null;
}

shaft.addEventListener('pointerdown', event => {
  if (castPointer !== null || !event.isPrimary || event.button !== 0 || !aimAt(event)) return;
  castPointer = event.pointerId;
  shaft.setPointerCapture(castPointer);
});
shaft.addEventListener('pointerup', event => {
  if (castPointer !== event.pointerId) return;
  castPointer = null;
  const aim = aimAt(event);
  if (aim && (aim.x !== 180 || aim.y !== 30)) start(fixture.seed, [{ tick: 1, type: 'cast', aim }]);
});
function cancel(event: PointerEvent) {
  if (event.pointerId === castPointer) castPointer = null;
}
shaft.addEventListener('pointercancel', cancel);
shaft.addEventListener('lostpointercapture', cancel);

function queueReel(type: 'reel-start' | 'reel-stop') {
  const command = { type, tick: state.tick + 1 };
  run.enqueue(command);
  commandsInUse.push(command);
  stopFrames ??= startFrames(advance);
}

function beginReel(input: number | string) {
  if (reel.disabled || reelInput !== null) return false;
  reelInput = input;
  queueReel('reel-start');
  return true;
}

function releaseReel() {
  if (reelInput === null) return;
  reelInput = null;
  queueReel('reel-stop');
}

reel.addEventListener('pointerdown', event => {
  if (event.isPrimary && event.button === 0 && beginReel(event.pointerId)) {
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
  event.preventDefault();
  if (!event.repeat) beginReel(event.key);
});
reel.addEventListener('keyup', event => {
  if (event.key !== reelInput) return;
  event.preventDefault();
  releaseReel();
});
reel.addEventListener('blur', releaseReel);
function cancelInputs() {
  castPointer = null;
  releaseReel();
}
window.addEventListener('blur', cancelInputs);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) cancelInputs();
});
render(state);

Object.defineProperty(window, 'gravehookCommands', { get: () => structuredClone(commandsInUse) });
replay.disabled = false;
replayReel.disabled = false;
