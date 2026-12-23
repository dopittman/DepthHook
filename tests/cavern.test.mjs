import assert from 'node:assert/strict'
import test from 'node:test'
import { verge, clearSegment, canOccupy, moveHook, guidePath, clearance } from '../dist/cavern.js'

test('the Verge connects every open tile, every creature and both arms of the masonry island', () => {
  const center = (x, y) => ({ x: (x + 0.5) * verge.tileSize, y: (y + 0.5) * verge.tileSize })
  for (const [y, row] of verge.rows.entries()) {
    assert.equal(row.length, verge.rows[0].length)
    for (const [x, tile] of [...row].entries()) {
      if (tile !== '.') continue
      const target = center(x, y)
      const path = guidePath(verge.origin, target)
      assert.deepEqual(path.at(-1), target)
      let previous = verge.origin
      for (const next of path) {
        assert.ok(clearSegment(previous, next))
        previous = next
      }
    }
  }
  for (const creature of verge.creatures) assert.ok(clearance(creature) >= creature.radius)
  assert.ok(!clearSegment(center(4, 8), center(11, 8)))
  for (const side of [4, 11]) assert.ok(clearSegment(center(side, 5), center(side, 11)))
})

test('swept movement stops at rock even when a proposed step would cross the entire island', () => {
  const start = { x: 4.5 * 48, y: 8.5 * 48 }
  const move = moveHook(start, { x: 8 * 48, y: 0 })
  assert.ok(move.x > start.x && move.x < 6 * 48)
  assert.ok(clearSegment(start, move) && canOccupy(move))
  assert.deepEqual(guidePath(start, { x: 7.5 * 48, y: 8.5 * 48 }), [])
  assert.ok(!clearSegment({ x: 7 * 48, y: 7 * 48 }, { x: 7 * 48, y: 8 * 48 }, 0))
})
