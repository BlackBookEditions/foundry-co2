import test from "node:test"
import assert from "node:assert/strict"
import { fillStack, hasStackRoom } from "../module/helpers/stacks.mjs"

test("une pile sans maximum accepte tout", () => {
  for (const max of [null, undefined, 0]) {
    assert.equal(hasStackRoom({ current: 500, max }), true)
    assert.deepEqual(fillStack({ current: 500, max }, 30), { total: 530, surplus: 0 })
  }
})

test("une pile est complétée jusqu'à son maximum, le reste est le surplus", () => {
  assert.deepEqual(fillStack({ current: 12, max: 20 }, 15), { total: 20, surplus: 7 })
  assert.deepEqual(fillStack({ current: 12, max: 20 }, 8), { total: 20, surplus: 0 })
})

test("une pile pleine, ou au-delà de son maximum, n'accepte rien et ne perd rien", () => {
  assert.equal(hasStackRoom({ current: 20, max: 20 }), false)
  assert.deepEqual(fillStack({ current: 20, max: 20 }, 15), { total: 20, surplus: 15 })
  assert.equal(hasStackRoom({ current: 25, max: 20 }), false)
  assert.deepEqual(fillStack({ current: 25, max: 20 }, 15), { total: 25, surplus: 15 })
})
