import assert from 'node:assert/strict'
import test from 'node:test'

test('renderer selection respects explicit preferences, identifies software WebGL once, and releases its probe', async () => {
  const backends = { AUTO: 0, CANVAS: 1, WEBGL: 2 }
  for (const [name, expected] of [['ANGLE SwiftShader', 1], ['Apple M1 Pro', 0], ['llvmpipe', 1], [null, 1]]) {
    let probes = 0, releases = 0
    const gpu = { RENDERER: 1, getParameter: () => name, getExtension: id => id === 'WEBGL_lose_context' ? { loseContext() { releases++ } } : null }
    globalThis.document = { createElement() { probes++; return { getContext: () => name ? gpu : null } } }
    globalThis.location = { search: '?graphics=canvas' }
    try {
      const { choosePhaserRenderer } = await import('../dist/phaser-backend.js?case='+String(name))
      assert.equal(choosePhaserRenderer(backends), backends.CANVAS)
      location.search='?graphics=webgl'
      assert.equal(choosePhaserRenderer(backends), backends.WEBGL)
      assert.equal(probes,0)
      location.search='?graphics=auto'
      assert.equal(choosePhaserRenderer(backends), expected)
      assert.equal(choosePhaserRenderer(backends), expected)
      assert.equal(probes,1)
      assert.equal(releases,name ? 1 : 0)
    } finally {
      delete globalThis.location
      delete globalThis.document
    }
  }
})
