import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { fixture, fixtures } from '../dist/fixture.js';
import { createRun } from '../dist/run.js';

export function replay(fps, recording = fixture) {
  const run = createRun(recording.seed, recording.commands, recording.encounter);
  for (let frame = 0; frame < fps * 30; frame++) {
    const state = run.advance(1000 / fps);
    if (!run.isActive()) {
      assert.deepEqual(run.events(), recording.expectedEvents);
      return state;
    }
  }
  throw new Error(`${recording.id} still running after thirty seconds at ${fps} fps`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const recording of fixtures) {
    const state = replay(30, recording);
    assert.deepEqual(replay(60, recording), state);
    console.log(JSON.stringify({ fixture: recording.id, contentVersion: recording.contentVersion,
      seed: recording.seed, commands: recording.commands, renderFps: [30, 60],
      events: recording.expectedEvents, state }, null, 2));
  }
}
