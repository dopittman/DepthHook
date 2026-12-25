import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { diveRecordings } from '../dist/dive-fixture.js';
import { createDiveRun } from '../dist/dive.js';
import { createExpeditionRun } from '../dist/hollow-encounter.js';

export function replayDive(recording, fps) {
  const { seed, commands, tuning, endTick } = recording;
  assert.ok(Number.isSafeInteger(endTick) && endTick >= 0, 'Invalid recording end tick');
  const run = createDiveRun(seed, commands, tuning, recording.version, recording.checkpoint);
  const frames = Math.ceil(endTick * fps / 30);
  for (let i = 0; i < frames; i++) run.advance(1000 / fps);
  const snapshot = run.snapshot();
  assert.equal(snapshot.tick, endTick, recording.id + ' end tick');
  assert.deepEqual(run.events(), recording.expectedEvents, recording.id + ' event history');
  run.dispose();
  return snapshot;
}

export function replayExpedition(trace, fps) {
  assert.ok(trace.version === 1 || trace.version === 2, 'Unknown expedition trace version');
  assert.ok(Number.isSafeInteger(trace.endTick) && trace.endTick >= 0, 'Invalid expedition end tick');
  const run = createExpeditionRun(trace.options,trace.version);
  try {
    for (const cmd of trace.commands) run.enqueue(cmd);
    for (let i = 0; i < Math.ceil(trace.endTick * fps / 30); i++) run.advance(1000 / fps);
    const snapshot = run.snapshot();
    assert.equal(snapshot.tick, trace.endTick);
    assert.deepEqual(run.events(),trace.events);
    return snapshot;
  } finally { run.dispose(); }
}

export function verifyDiveRecordings() {
  const ids = new Set();
  for (const recording of diveRecordings) {
    assert.ok(!ids.has(recording.id), 'Duplicate dive recording ID');
    ids.add(recording.id);
    const snapshot = replayDive(recording, 30);
    assert.deepEqual(replayDive(recording, 60), snapshot);
    console.log(recording.id + ' · ' + snapshot.phase + ' at tick ' + snapshot.tick + ' · 30/60 fps agree');
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2]) {
    const trace = JSON.parse(await readFile(process.argv[2], 'utf8'));
    if (trace.options?.order) {
      for (const fps of [30,60]) assert.deepEqual(replayExpedition(trace,fps),trace.snapshot);
      console.log('Exported expedition reproduced at both frame rates through tick ' + trace.endTick);
    } else {
      assert.ok([1,2,3].includes(trace.version), 'Unknown dive trace version');
      assert.equal(trace.ticksPerSecond, 30);
      assert.equal(trace.region, 'fractured-verge');
      const recording = { ...trace, id: 'exported dive', expectedEvents: trace.events };
      for (const fps of [30, 60]) assert.deepEqual(replayDive(recording, fps), trace.snapshot);
      console.log('Exported dive reproduced at both frame rates through tick ' + trace.endTick);
      const sample = trace.scrollingFrames;
      if (sample?.frames > 0 && sample.elapsedMs > 0) {
        const fps = 1000 * sample.frames / sample.elapsedMs;
        console.log('Steering on recording device: ' + fps.toFixed(1) + ' fps average, ' +
          sample.over34Ms + '/' + sample.frames + ' frames over 34 ms, longest ' + sample.longestMs.toFixed(1) + ' ms.');
      }
    }
  } else verifyDiveRecordings();
}
