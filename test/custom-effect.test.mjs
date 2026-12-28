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
