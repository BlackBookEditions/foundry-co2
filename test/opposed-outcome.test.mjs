import test from "node:test"
import assert from "node:assert/strict"
import { buildOpposedFormula, computeOpposedOutcome, getRolledDices, recomputeOpposedTarget } from "../module/helpers/opposed-outcome.mjs"

const jet = (total, special = "") => ({ total, isCritical: special === "critique", isFumble: special === "1" })
const issue = (attacker, defender) => {
  const { isSuccess, isFailure, isTie } = computeOpposedOutcome({ attacker, defender })
  assert.equal([isSuccess, isFailure, isTie].filter(Boolean).length, 1)
  return isSuccess ? "attaquant" : isFailure ? "défenseur" : "égalité"
}

test("le plus haut total l'emporte, et l'égalité ne profite à personne", () => {
  assert.equal(issue(jet(16), jet(15)), "attaquant")
  assert.equal(issue(jet(14), jet(15)), "défenseur")
  assert.equal(issue(jet(15), jet(15)), "égalité")
})

test("un seul critique l'emporte quel que soit le total adverse (COF2 p. 201)", () => {
  assert.equal(issue(jet(20, "critique"), jet(30)), "attaquant")
  assert.equal(issue(jet(30), jet(20, "critique")), "défenseur")
  assert.equal(issue(jet(20, "critique"), jet(30, "1")), "attaquant")
})

test("deux critiques se départagent au total (COC2 p. 60), et un critique battu n'a pas d'effet", () => {
  assert.equal(issue(jet(30, "critique"), jet(22, "critique")), "attaquant")
  assert.equal(issue(jet(22, "critique"), jet(30, "critique")), "défenseur")
  assert.equal(computeOpposedOutcome({ attacker: jet(22, "critique"), defender: jet(30, "critique") }).isCritical, false)
})

test("un seul 1 échoue, deux 1 se départagent au total", () => {
  assert.equal(issue(jet(12, "1"), jet(8)), "défenseur")
  assert.equal(issue(jet(8), jet(12, "1")), "attaquant")
  assert.equal(issue(jet(9, "1"), jet(3, "1")), "attaquant")
})

test("point de chance : il change le total, pas le critique adverse", () => {
  const cible = { uuid: "a", difficulty: 20, opposeIsCritical: true, opposeIsFumble: false }
  assert.equal(recomputeOpposedTarget(cible, jet(28)).isFailure, true)
  assert.equal(recomputeOpposedTarget({ ...cible, opposeIsCritical: false }, jet(28)).isSuccess, true)
  assert.equal(recomputeOpposedTarget({ ...cible, difficulty: 32 }, jet(28, "critique")).isFailure, true)
})

test("formule du jet de la cible : signes simplifiés, valeurs nulles omises", () => {
  assert.equal(buildOpposedFormula("1d20", [2, 3, 0]), "1d20 + 2 + 3")
  assert.equal(buildOpposedFormula("2d20kl", [2, 0, -5]), "2d20kl + 2 - 5")
  assert.equal(buildOpposedFormula("1d20", [0, 0, 0]), "1d20")
  assert.equal(buildOpposedFormula("1d20", [undefined, 0, -2]), "1d20 - 2")
})

test("dés tirés : gardés et écartés, sans les dés qui suivent le d20", () => {
  const d20 = {
    results: [
      { result: 12, active: true },
      { result: 4, active: false, discarded: true },
    ],
  }
  const expected = [
    { result: 12, active: true },
    { result: 4, active: false },
  ]
  assert.deepEqual(getRolledDices({ dice: [d20, { results: [{ result: 3, active: true }] }] }), expected)
  assert.deepEqual(getRolledDices({ dice: [] }), [])
})
