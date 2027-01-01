import test from "node:test"
import assert from "node:assert/strict"
import { computeManeuverModifiers, getKnockoutTest, getPushDistance, getSizeModifier, resolveManeuverEffect } from "../module/helpers/maneuvers.mjs"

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
  // Attaque de contact déjà réglée sur l'AGI : rien à remplacer
  assert.equal(total(overturn, { finesse: true, meleeAbility: "agi" }), total(overturn))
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

const push = { id: "push", label: "", push: { ability: "for", bonus: 3 } }

test("repousser : recul de FOR + 3 m, perdu en DEF si la cible est acculée", () => {
  assert.equal(getPushDistance(push, abilities), 6)
  assert.equal(getPushDistance(push, { for: -5 }), 0)
  assert.equal(getPushDistance(overturn, abilities), 0)
  assert.equal(resolveManeuverEffect(push, { abilities }), null)
  assert.deepEqual(resolveManeuverEffect(push, { abilities, cornered: true }), { modifiers: [{ subtype: "combat", target: "def", value: -6 }] })
  assert.equal(resolveManeuverEffect(push, { abilities: { for: -5 }, cornered: true }), null)
})

test("effet au choix : le premier par défaut", () => {
  const hinder = { id: "hinder", label: "", choices: [{ id: "slowed" }, { id: "attack" }] }
  assert.equal(resolveManeuverEffect(hinder, { choice: "attack" }).id, "attack")
  assert.equal(resolveManeuverEffect(hinder).id, "slowed")
  assert.equal(resolveManeuverEffect(hinder, { choice: "inconnu" }).id, "slowed")
  assert.equal(resolveManeuverEffect(distract), null)
})

test("assommer : cible surprise et de NC inférieur au niveau de l'attaquant", () => {
  const stun = { id: "stun", label: "", knockout: { ability: "con", difficulty: 10, bludgeoningDifficulty: 15 } }
  assert.deepEqual(getKnockoutTest(stun, { surprised: true, weaker: true }), { ability: "con", difficulty: 10 })
  assert.deepEqual(getKnockoutTest(stun, { surprised: true, weaker: true, bludgeoning: true }), { ability: "con", difficulty: 15 })
  assert.equal(getKnockoutTest(stun, { surprised: false, weaker: true }), null)
  assert.equal(getKnockoutTest(stun, { surprised: true, weaker: false }), null)
  assert.equal(getKnockoutTest(overturn, { surprised: true, weaker: true }), null)
})

test("une cible acculée reçoit les états déclarés par la manœuvre, en plus du malus en DEF", () => {
  const push = { id: "push", push: { ability: "for", bonus: 3, statuses: ["cornered"] } }
  assert.deepEqual(resolveManeuverEffect(push, { abilities: { for: 3 }, cornered: true }), {
    modifiers: [{ subtype: "combat", target: "def", value: -6 }],
    statuses: ["cornered"],
  })
})
