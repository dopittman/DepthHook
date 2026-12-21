import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { expectedContact, fixture } from '../dist/fixture.js';
import { createRun } from '../dist/run.js';

export function replay(fps) {
  const run = createRun(fixture.seed, fixture.commands);
  for (let frame = 0; frame < fps * 5; frame++) {
    const state = run.advance(1000 / fps);
    if (state.phase === 'latched' || state.phase === 'missed') return state;
  }
  throw new Error(`Replay still running after five seconds at ${fps} fps`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const state = replay(30);
  assert.deepEqual(state.contact, expectedContact);
  assert.equal(state.phase, 'latched');
  assert.deepEqual(replay(60), state);
  console.log(JSON.stringify({ fixture: fixture.id, contentVersion: fixture.contentVersion,
    seed: fixture.seed, commands: fixture.commands, renderFps: [30, 60], state }, null, 2));
}
