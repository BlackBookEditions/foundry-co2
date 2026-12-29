import test from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

import { resolveCriticalThreshold } from "../module/helpers/critical-threshold.mjs"
import { describeFormula, describeResolver, formatSummaryTooltip } from "../module/helpers/resolver-summary.mjs"

const translations = JSON.parse(readFileSync(new URL("../lang/fr.json", import.meta.url), "utf8"))
const lookup = (key) => key.split(".").reduce((node, part) => node?.[part], translations)
const localize = (key) => {
  assert.equal(typeof lookup(key), "string", `clé absente de fr.json : ${key}`)
  return lookup(key)
}
globalThis.game = {
  i18n: {
    localize,
    has: (key) => typeof lookup(key) === "string",
    format: (key, data) => localize(key).replace(/\{(\w+)\}/g, (match, name) => data[name]),
  },
}

const VALUES = { "@atc": "5", "1d4° + @for": "1d6 + 2", "10+@int": "13", "1d8 + @cha": "1d8 + 3", "2d4°": "2d6" }
const evaluate = (formula) => VALUES[formula] ?? null
const resolver = (data) => ({
  target: { type: "none", scope: "all", number: "0" },
  additionalEffect: { active: false },
  bonusDiceAdd: false,
  malusDiceAdd: false,
  ...data,
})
const SLASHING = { formula: "1d4° + @for", damageType: "slashing", qualities: [] }
const FIRE = { formula: "1d6", damageType: "fire", qualities: [], isBonusDice: true }

test("attaque avec acteur : bonus chiffré, critique et dommages en noms et valeurs", () => {
  const attack = resolver({ type: "attack", skill: { formula: "@atc", difficulty: "@cible.def" } })
  assert.deepEqual(describeResolver(attack, { attackType: "melee", critical: 19, damageParts: [SLASHING, FIRE], evaluate }), [
    "Attaque de contact +5 contre la DEF de la cible.",
    "Critique de 19 à 20.",
    "Inflige 1d4° + FOR (1d6 + 2) DM tranchants + 1d6 DM de feu (non doublés en critique).",
  ])
})

test("attaque sans acteur : noms seuls, et rien sur un critique à 20", () => {
  const attack = resolver({ type: "attack", skill: { formula: "@atc", difficulty: "@cible.def" } })
  assert.deepEqual(describeResolver(attack, { attackType: "melee", damageParts: [SLASHING] }), [
    "Attaque de contact contre la DEF de la cible.",
    "Inflige 1d4° + FOR DM tranchants.",
  ])
})

test("difficulté : jet opposé, valeur fixe, formule composée ou absente", () => {
  const describe = (formula, difficulty, attackType) => describeResolver(resolver({ type: "attack", skill: { formula, difficulty } }), { attackType })[0]
  assert.equal(describe("@atm", " @oppose.atm", "magical"), "Attaque magique contre l'attaque magique de la cible (jet opposé).")
  assert.equal(describe("+6", "15"), "Jet d'attaque +6, difficulté 15.")
  assert.equal(describe("@atm", "10 + @cible.con", "magical"), "Attaque magique contre 10 + CON de la cible.")
  assert.equal(describe("@int", ""), "Jet d'attaque : INT.")
})

test("attaque automatique, soin, sauvegarde et consommable", () => {
  const cold = { formula: "2d4°", damageType: "cold", qualities: ["magic"] }
  assert.deepEqual(describeResolver(resolver({ type: "auto" }), { damageParts: [cold], evaluate }), [
    "Inflige 2d4° (2d6) DM de froid, sans jet d'attaque.",
    "Propriétés : Magique.",
  ])
  assert.deepEqual(describeResolver(resolver({ type: "heal", skill: { formula: "1d8 + @cha" } }), { evaluate }), ["Rend 1d8 + CHA (1d8 + 3) PV.", "Cible : le lanceur."])
  assert.deepEqual(describeResolver(resolver({ type: "save", saveAbility: "agi", saveDifficulty: "10+@int", halfDmgOnSave: true }), { damageParts: [FIRE], evaluate }), [
    "Sauvegarde de la cible : Agilité, difficulté 10 + INT (13).",
    "Inflige 1d6 DM de feu, la moitié si la sauvegarde est réussie.",
  ])
  assert.deepEqual(describeResolver(resolver({ type: "consumable" })), ["Consomme une unité de l'objet."])
})

test("effet : états, durée, modificateurs, et effet jamais posé", () => {
  const effect = (data) =>
    resolver({ type: "buffDebuff", additionalEffect: { active: true, applyOn: "always", unit: "round", duration: "3", statuses: new Set(["weakened"]), ...data } })
  assert.deepEqual(describeResolver(effect()), ["Effet : Affaibli, pendant 3 rounds."])
  assert.deepEqual(describeResolver(effect({ statuses: [], duration: "0" }), { action: { modifiers: [{}] } }), ["Effet : modificateurs de l'action, pendant 1 round."])
  assert.deepEqual(describeResolver(effect({ statuses: [], formula: "1d6", formulaType: "damage", elementType: "fire", unit: "combat" })), [
    "Effet : 1d6 DM de feu par round, jusqu'à la fin du combat.",
  ])
  assert.deepEqual(describeResolver(effect({ applyOn: "success" })), ["Aucun effet configuré."])
  assert.deepEqual(describeResolver(resolver({ type: "buffDebuff" })), ["Aucun effet configuré."])
})

test("tournures : bonus ajouté à l'attaque, soin signé et soin négatif", () => {
  const attack = resolver({ type: "attack", skill: { formula: "@atc + @cha", difficulty: "" } })
  assert.deepEqual(describeResolver(attack, { attackType: "melee", evaluate: () => "7" }), ["Attaque de contact + CHA (+7)."])
  const heal = (formula) => describeResolver(resolver({ type: "heal", skill: { formula } }))[0]
  assert.equal(heal("+5"), "Rend 5 PV.")
  assert.equal(heal("-2d4°"), "Retire 2d4° PV.")
  assert.equal(heal("2d4 - @cha"), "Rend 2d4 - CHA PV.")
})

test("cibles : portée et nombre", () => {
  const target = (data) => describeResolver(resolver({ type: "heal", skill: { formula: "5" }, target: data }))[1]
  assert.equal(target({ type: "single", scope: "all", number: "0" }), undefined)
  assert.equal(target({ type: "single", scope: "allies", number: "1" }), "Cible : un allié.")
  assert.equal(target({ type: "multiple", scope: "enemies", number: "0" }), "Cibles : ennemis, sans limite de nombre.")
  assert.equal(target({ type: "multiple", scope: "allies", number: "@rang" }), "Cibles : rang alliés au maximum.")
})

test("formules : crochets, rang collé à un dé, maître, et variable inconnue laissée telle quelle", () => {
  assert.equal(describeFormula("@rang[1d6,1d8]+@for"), "[1d6 / 1d8 selon le rang] + FOR")
  assert.equal(describeFormula("@toutrang[5]"), "nombre de voies au rang 5")
  assert.equal(describeFormula("@nivmod[10,1]"), "[1 dès le niveau 10]")
  assert.equal(describeFormula("@arme.dmg + 1d4°"), "DM de l'arme + 1d4°")
  assert.equal(describeFormula("15-@rang"), "15 - rang")
  assert.equal(describeFormula("-1d4°"), "-1d4°")
  assert.equal(describeFormula("@master.niv"), "niveau du maître")
  assert.equal(describeFormula("@foo + @oppose.mag"), "@foo + @oppose.mag")
})

test("un type de dommages ajouté par un module garde son libellé", () => {
  assert.deepEqual(describeResolver(resolver({ type: "auto" }), { damageParts: [{ formula: "1d6", damageType: "ombre" }] }), ["Inflige 1d6 DM (ombre), sans jet d'attaque."])
})

test("l'infobulle échappe le texte saisi et sépare les résolutions", () => {
  assert.equal(formatSummaryTooltip([["<b>", "x"], [], ["y"]]), "<p>&#60;b&#62;<br>x</p><p>y</p>")
  assert.equal(formatSummaryTooltip([[]]), "")
})

test("seuil de critique : acteur par défaut, bonus déduit, plancher à 16", () => {
  assert.equal(resolveCriticalThreshold("", 19), 19)
  assert.equal(resolveCriticalThreshold("19"), 19)
  assert.equal(resolveCriticalThreshold("19", 18), 17)
  assert.equal(resolveCriticalThreshold("17", 18), 16)
})
