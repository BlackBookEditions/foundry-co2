import test from "node:test"
import assert from "node:assert/strict"

// Comme dans Foundry, toObject() rend les données reçues par le constructeur : une modification faite ensuite sur l'instance n'y figure pas
class DataModel {
  constructor(data = {}) {
    this._source = structuredClone(data)
    Object.assign(this, structuredClone(data))
  }

  toObject() {
    return structuredClone(this._source)
  }
}
globalThis.foundry = { abstract: { DataModel }, utils: { deepClone: structuredClone } }
globalThis.CONFIG = {}

const { default: CustomEffectData } = await import("../module/models/schemas/custom-effect.mjs")

test("un effet transmis par un joueur au MJ garde toutes ses données", () => {
  const data = {
    name: "Bénédiction",
    source: "Actor.a.Item.b",
    statuses: ["confused"],
    unit: "round",
    duration: "2",
    startedAt: 1,
    previousRound: 0,
    remainingTurn: 2,
    modifiers: [{ type: "capacity", subtype: "combat", target: "def", apply: "both", value: "2" }],
    formulaType: "heal",
    formula: "1",
    elementType: "fire",
    slug: "a-benediction",
  }
  const received = JSON.parse(JSON.stringify(data))
  assert.deepEqual(CustomEffectData.createFromCE(received).toObject(), data)
})

test("l'infobulle d'un effet décrit toutes les cibles de modificateur, sans erreur pour une cible inconnue", () => {
  globalThis.game = { i18n: { localize: (key) => key } }
  const describe = (subtype, target, value = "5") => new CustomEffectData({ unit: "round", duration: "1", modifiers: [{ subtype, target, value }] }).tooltip

  assert.match(describe("damageImmunity", "allPhysical", "0"), /damageImmunity - CO\.damage\.group\.allPhysical<br/)
  assert.match(describe("damageReduction", "fire"), /damageReduction - CO\.damage\.fire : 5<br/)
  assert.match(describe("damageReduction", "ice"), /CO\.damage\.cold : 5/)
  assert.match(describe("damageVulnerability", "allDamage"), /CO\.damage\.group\.allDamage<br/)
  assert.match(describe("damageVulnerability", "magic"), /CO\.damage\.quality\.magic<br/)
  assert.match(describe("combat", "def"), /CO\.combat\.long\.def : 5/)
  assert.match(describe("inconnu", "inconnue"), /inconnu - inconnue : 5/)
})

test("le résumé d'un effet donne son nom et sa durée", () => {
  globalThis.game = { i18n: { localize: (key) => key, format: (key, { count }) => `${key} ${count}` } }
  const summary = (data) => new CustomEffectData({ name: "Distrait", ...data }).summary

  assert.equal(summary({ unit: "round", remainingTurn: 1 }), "Distrait (CO.customEffect.remainingRound 1)")
  assert.equal(summary({ unit: "round", remainingTurn: 2 }), "Distrait (CO.customEffect.remainingRounds 2)")
  assert.equal(summary({ unit: "combat" }), "Distrait (CO.customEffect.untilCombatEnd)")
  assert.equal(summary({ unit: "unlimited" }), "Distrait (CO.resolver.summary.duration.unlimited)")
})
