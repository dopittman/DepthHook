import assert from 'node:assert/strict'
import test from 'node:test'
import { gameKey, keyLabel, reduceMotion, sfxVolume, useInputSettings, validateInputSettings } from '../dist/input-settings.js'

test('old profiles keep the original controls and a remap releases the previous physical key', () => {
  useInputSettings({})
  assert.equal(gameKey('ArrowDown'), 'ArrowDown')
  assert.equal(sfxVolume(), 0.7)
  const settings = { bindings: { ArrowDown: 'KeyS', KeyM: 'KeyL', KeyL: 'KeyM' }, volume: 0, mirror: true }
  validateInputSettings(settings)
  useInputSettings(settings)
  try {
    assert.equal(gameKey('ArrowDown'), '')
    assert.equal(gameKey('KeyS'), 'ArrowDown')
    assert.equal(keyLabel('ArrowDown'), 'S')
    assert.equal(gameKey('KeyL'), 'KeyM')
    assert.equal(gameKey('KeyM'), 'KeyL')
    assert.equal(gameKey('Escape'), 'Escape')
    assert.equal(sfxVolume(), 0)
  } finally {
    useInputSettings({})
  }
})

test('imported controls reject overlapping, unknown and out-of-range settings', () => {
  for (const settings of [
    { bindings: { ArrowDown: 'ArrowUp' } }, { bindings: { Forward: 'KeyQ' } },
    { bindings: { ArrowUp: 'Escape' } }, { volume: -1 }, { volume: 101 }, { mirror: 'false' }, { motion: true },
  ]) assert.throws(() => validateInputSettings(settings))
  validateInputSettings({ volume: 100, bindings: {} })
})

test('the motion preference can follow the device or override it in either direction', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia')
  let reduced = true
  Object.defineProperty(globalThis, 'matchMedia', { configurable: true, value: () => ({ matches: reduced }) })
  try {
    useInputSettings({})
    assert.equal(reduceMotion(), true)
    useInputSettings({ motion: 'full' })
    assert.equal(reduceMotion(), false)
    reduced = false
    useInputSettings({ motion: 'system' })
    assert.equal(reduceMotion(), false)
    useInputSettings({ motion: 'reduce' })
    assert.equal(reduceMotion(), true)
  } finally {
    useInputSettings({})
    if (original) Object.defineProperty(globalThis, 'matchMedia', original)
    else delete globalThis.matchMedia
  }
})
