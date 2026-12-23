import { createRun } from './run.js';
import { fixture } from './fixture.js';
import type { CastCommand, Snapshot } from './domain.js';

import { startFrames } from './platform.js';
import { mountRenderer } from './renderer.js';
const shaft = document.querySelector<HTMLElement>('#shaft')!;
const phase = document.querySelector<HTMLElement>('#phase')!;
const tick = document.querySelector<HTMLElement>('#tick')!;
const result = document.querySelector<HTMLOutputElement>('output')!;
const replay = document.querySelector<HTMLButtonElement>('button')!;
let run = createRun(fixture.seed, []);
let state = run.snapshot();
let stopFrames: (() => void) | undefined;
let commandsInUse: readonly CastCommand[] = [];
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
  const message = s.contact ? `${s.contact.targetId} · tick ${s.contact.tick}`
    : s.phase === 'missed' ? 'No contact' : s.phase === 'casting' ? 'Cast in flight' : 'Awaiting cast';
  if (result.value !== message) result.value = message;
}

function advance(elapsedMs: number) {
  state = run.advance(elapsedMs);
  render(state);
  return state.phase !== 'latched' && state.phase !== 'missed';
}

function start(commands: readonly CastCommand[]) {
  commandsInUse = commands;
  stopFrames?.();
  run = createRun(fixture.seed, commands);
  state = run.snapshot();
  render(state);
  stopFrames = startFrames(advance);
}

Object.defineProperty(window, 'gravehookEvents', { get: () => run.events() });
Object.defineProperty(window, 'gravehookSnapshot', { get: () => structuredClone(state) });
replay.addEventListener('click', () => start(fixture.commands));
let pointer: number | null = null;

function aimAt(event: PointerEvent) {
  const bounds = shaft.getBoundingClientRect();
  const x = (event.clientX - bounds.left) * 360 / bounds.width;
  const y = (event.clientY - bounds.top) * 560 / bounds.height;
  return x >= 0 && x <= 360 && y >= 0 && y <= 560 ? {x, y} : null;
}

shaft.addEventListener('pointerdown', event => {
  if (pointer !== null || !event.isPrimary || event.button !== 0 || !aimAt(event)) return;
  pointer = event.pointerId;
  shaft.setPointerCapture(pointer);
});
shaft.addEventListener('pointerup', event => {
  if (pointer !== event.pointerId) return;
  pointer = null;
  const aim = aimAt(event);
  if (aim && (aim.x !== 180 || aim.y !== 30)) start([{ tick: 1, type: 'cast', aim }]);
});
function cancel(event: PointerEvent) {
  if (event.pointerId === pointer) pointer = null;
}
shaft.addEventListener('pointercancel', cancel);
shaft.addEventListener('lostpointercapture', cancel);
render(state);

Object.defineProperty(window, 'gravehookCommands', { get: () => structuredClone(commandsInUse) });
replay.disabled = false;
