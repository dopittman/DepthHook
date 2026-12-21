import { createRun } from './run.js';
import { fixture } from './fixture.js';
import type { CastCommand, Snapshot } from './domain.js';

const shaft = document.querySelector<SVGSVGElement>('#shaft')!;
const targets = document.querySelector<SVGGElement>('#targets')!;
const hook = document.querySelector<SVGPathElement>('#hook')!;
const chain = document.querySelector<SVGLineElement>('#chain')!;
const phase = document.querySelector<HTMLElement>('#phase')!;
const tick = document.querySelector<HTMLElement>('#tick')!;
const result = document.querySelector<HTMLOutputElement>('output')!;
const replay = document.querySelector<HTMLButtonElement>('button')!;
let run = createRun(fixture.seed, []);
let state = run.snapshot();
let frame = 0;
let previous = 0;
const markers = new Map<string, SVGGElement>();

function marker(id: string) {
  const group = document.createElementNS(shaft.namespaceURI!, 'g') as SVGGElement;
  // Static geometry is scaled to each target's collision radius.
  group.dataset.targetId = id;
  const drawing = document.querySelector<SVGGElement>('#wisp')!.cloneNode(true) as SVGGElement;
  drawing.removeAttribute('id');
  group.append(drawing);
  markers.set(id, group);
  targets.append(group);
  return group;
}

function render(s: Snapshot) {
  for (const target of s.targets) {
    const sprite = markers.get(target.id) ?? marker(target.id);
    sprite.classList.toggle('latched', s.contact?.targetId === target.id);
    sprite.setAttribute('transform', `translate(${target.x} ${target.y}) scale(${target.radius})`);
  }
  chain.setAttribute('x2', String(s.hook.x));
  chain.setAttribute('y2', String(s.hook.y));
  hook.setAttribute('transform', `translate(${s.hook.x} ${s.hook.y})`);
  tick.textContent = String(s.tick);
  phase.textContent = s.phase;
  const message = s.contact ? `${s.contact.targetId} · tick ${s.contact.tick}`
    : s.phase === 'missed' ? 'No contact' : s.phase === 'casting' ? 'Cast in flight' : 'Awaiting cast';
  if (result.value !== message) result.value = message;
}

function advance(now: number) {
  state = run.advance(Math.max(0, now - previous));
  previous = now;
  render(state);
  if (state.phase !== 'latched' && state.phase !== 'missed') frame = requestAnimationFrame(advance);
}

function start(commands: readonly CastCommand[]) {
  cancelAnimationFrame(frame);
  run = createRun(fixture.seed, commands);
  state = run.snapshot();
  render(state);
  previous = performance.now();
  frame = requestAnimationFrame(advance);
}

Object.defineProperty(window, 'gravehookSnapshot', { get: () => structuredClone(state) });
replay.addEventListener('click', () => start(fixture.commands));
let pointer: number | null = null;

function aimAt(event: PointerEvent) {
  const matrix = shaft.getScreenCTM();
  if (!matrix) return null;
  const {x, y} = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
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
