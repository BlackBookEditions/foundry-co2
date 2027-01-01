import test from "node:test"
import assert from "node:assert/strict"
import { getStanceOpposedBonus } from "../module/helpers/defense-stances.mjs"

const def = (value) => [{ key: "system.combat.def.bonuses.effects", mode: 2, value }]
const stances = [{ id: "partialDef" }, { id: "fullDef" }]
const statusEffects = [{ id: "stun", changes: def(-5) }, { id: "dead" }, { id: "partialDef", changes: def(3) }, { id: "fullDef", changes: def(5) }]
const bonus = (...active) => getStanceOpposedBonus(stances, statusEffects, (id) => active.includes(id))

test("défense partielle et totale : leur bonus de DEF vaut aussi pour les tests opposés", () => {
  assert.equal(bonus("partialDef"), 3)
  assert.equal(bonus("fullDef"), 5)
})

test("sans posture active, aucun bonus, et les autres états ne comptent pas", () => {
  assert.equal(bonus(), 0)
  assert.equal(bonus("stun"), 0)
  assert.equal(bonus("stun", "fullDef"), 5)
  assert.equal(
    getStanceOpposedBonus([], statusEffects, () => true),
    0,
  )
  assert.equal(
    getStanceOpposedBonus([{ id: "inconnue" }], statusEffects, () => true),
    0,
  )
})
