import test from "node:test"
import assert from "node:assert/strict"
import { computeManeuverModifiers, getSizeModifier } from "../module/helpers/maneuvers.mjs"

const sizeOrder = ["tiny", "verySmall", "small", "medium", "large", "huge", "colossal"]
const overturn = { id: "overturn", label: "", modifier: -5, quadrupedModifier: -10, size: true }
const distract = { id: "distract", label: "", ability: "cha" }
const abilities = { for: 3, agi: 1, cha: 2 }
const total = (maneuver, context) => computeManeuverModifiers(maneuver, { abilities, sizeOrder, ...context }).total

test("taille : le plus petit est désavantagé, de 5 par catégorie", () => {
  assert.equal(getSizeModifier("medium", "large", sizeOrder), -5)
  assert.equal(getSizeModifier("large", "medium", sizeOrder), 5)
  assert.equal(getSizeModifier("small", "huge", sizeOrder), -15)
  assert.equal(getSizeModifier("medium", "medium", sizeOrder), 0)
  assert.equal(getSizeModifier("medium", null, sizeOrder), 0)
  assert.equal(getSizeModifier("", "large", sizeOrder), 0)
})

test("la taille ne compte que pour les manœuvres concernées", () => {
  assert.equal(total(overturn, { attackerSize: "medium", targetSize: "large" }), -10)
  assert.equal(total(distract, { attackerSize: "medium", targetSize: "large" }), 2)
})

test("quadrupède : -10 remplace le -5 de Renverser, sans effet sur les autres manœuvres", () => {
  assert.equal(total(overturn, { quadruped: true }), -10)
  assert.equal(total({ id: "disarm", modifier: -5 }, { quadruped: true }), -5)
})

test("répétition : rien à la première tentative, puis -5 cumulatif", () => {
  assert.deepEqual(
    [0, 1, 2].map((attempts) => total(overturn, { attempts })),
    [-5, -10, -15],
  )
})

test("finesse : l'AGI remplace la FOR", () => {
  assert.equal(total(overturn, { finesse: true }), -7)
})

test("le détail omet les lignes nulles et son total est exact", () => {
  const context = { abilities, sizeOrder, attackerSize: "large", targetSize: "medium", attempts: 1, freeModifier: "2" }
  assert.deepEqual(computeManeuverModifiers(overturn, context), {
    modifiers: [
      { id: "maneuver", value: -5 },
      { id: "size", value: 5 },
      { id: "repetition", value: -5 },
      { id: "free", value: 2 },
    ],
    total: -3,
  })
  assert.deepEqual(computeManeuverModifiers({ id: "hinder" }), { modifiers: [], total: 0 })
})
