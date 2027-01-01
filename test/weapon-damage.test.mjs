import test from "node:test"
import assert from "node:assert/strict"
import { applyWeaponToResolver, getCommonWeaponTraits, getWeaponChoices, replaceWeaponFormula, usesWeapon } from "../module/helpers/weapon-damage.mjs"

const attack = (type, damage, skill = type === "ranged" ? "@atd" : "@atc", dmg = {}) => ({ type, resolvers: [{ skill: { formula: skill }, dmg: { formula: damage, ...dmg } }] })
const weapon = (name, damagetype, actions, damageQualities = []) => ({
  name,
  system: { damagetype, damageQualities: new Set(damageQualities), actions, weaponReferenceAction: actions[0] },
})
const sword = weapon("Épée longue", "slashing", [attack("melee", "1d8 + @for")], ["magic"])
const dagger = weapon("Dague", "piercing", [attack("melee", "1d4 + @for")])
const pistol = weapon("Pétoire", "piercing", [attack("ranged", "1d10")])
const spear = weapon("Lance", "piercing", [attack("melee", "1d6 + @for"), attack("ranged", "1d6")])
const actor = (...equippedWeapons) => ({ equippedWeapons })
const names = (...args) => getWeaponChoices(...args).map((choice) => choice.name)

test("une capacité ne propose que les armes du même type que l'action", () => {
  assert.deepEqual(names(actor(sword, pistol), "ranged"), ["Pétoire"])
  assert.deepEqual(names(actor(pistol, sword), "melee"), ["Épée longue"])
  assert.deepEqual(names(actor(sword, dagger), "melee"), ["Épée longue", "Dague"])
  // Une action sans type d'attaque accepte toutes les armes équipées
  assert.deepEqual(names(actor(sword, pistol), "buff"), ["Épée longue", "Pétoire"])
})

test("une arme à deux attaques utilise celle qui convient", () => {
  assert.equal(getWeaponChoices(actor(spear), "melee")[0].damage, "1d6 + @for")
  const [thrown] = getWeaponChoices(actor(spear), "ranged")
  assert.deepEqual([thrown.damage, thrown.skill], ["1d6", "@atd"])
})

test("des armes qui donnent le même jet ne demandent pas de choix", () => {
  assert.equal(getWeaponChoices(actor(dagger, { ...dagger, name: "Autre dague" }), "melee").length, 1)
  const magicDagger = weapon("Dague", "piercing", [attack("melee", "1d4 + @for")], ["magic"])
  assert.equal(getWeaponChoices(actor(dagger, magicDagger), "melee").length, 2)
})

test("une action à distance demande une arme à distance, une action de contact se fait sinon à mains nues", () => {
  const unarmed = { name: "", damage: "1d3", skill: "@atc", damageType: "bludgeoning", qualities: [] }
  assert.deepEqual(getWeaponChoices(actor(), "melee"), [unarmed])
  assert.deepEqual(getWeaponChoices(actor({ name: "Grenade", system: { actions: [], weaponReferenceAction: undefined } }), "melee"), [unarmed])
  assert.deepEqual(getWeaponChoices(actor(pistol), "melee"), [unarmed])
  assert.deepEqual(getWeaponChoices(actor(), "buff"), [unarmed])
  assert.deepEqual(getWeaponChoices(actor(sword), "ranged"), [])
  assert.deepEqual(getWeaponChoices(actor(), "ranged"), [])
  assert.deepEqual(getWeaponChoices(null, "melee"), [])
})

test("valeurs communes : ce qui dépend de l'arme vaut null", () => {
  const common = getCommonWeaponTraits(getWeaponChoices(actor(sword, dagger), "melee"))
  assert.deepEqual(common, { damage: null, skill: "@atc", damageType: null, qualities: null })
  assert.equal(replaceWeaponFormula("@arme.dmg + 2d4°", common), null)
  assert.equal(replaceWeaponFormula("@arme.skill + 2", common), "@atc + 2")
  assert.equal(replaceWeaponFormula("1d4°", common), "1d4°")
  assert.deepEqual(getCommonWeaponTraits(getWeaponChoices(actor(sword), "melee")), { damage: "1d8 + @for", skill: "@atc", damageType: "slashing", qualities: ["magic"] })
  assert.deepEqual(getCommonWeaponTraits([]), { damage: null, skill: null, damageType: null, qualities: null })
})

test("l'arme choisie donne ses formules, son type et ses qualités, sans remplacer un type configuré", () => {
  const [choice] = getWeaponChoices(actor(sword), "melee")
  const data = applyWeaponToResolver(
    {
      skill: { formula: "@arme.skill", difficulty: "@cible.def" },
      dmg: { formula: "(@arme.dmg)*2" },
      damageParts: [
        { formula: "1d6", damageType: "", qualities: [] },
        { formula: "@arme.dmg", damageType: "fire", qualities: ["silver"] },
      ],
      additionalEffect: { formula: "@arme.dmg/2", elementType: "" },
    },
    choice,
  )
  assert.deepEqual(data, {
    skill: { formula: "@atc", difficulty: "@cible.def" },
    dmg: { formula: "(1d8 + @for)*2", type: "slashing", qualities: ["magic"] },
    damageParts: [
      { formula: "1d6", damageType: "", qualities: [] },
      { formula: "1d8 + @for", damageType: "fire", qualities: ["silver", "magic"] },
    ],
    additionalEffect: { formula: "1d8 + @for/2", elementType: "slashing" },
  })
})

test("une résolution sans dommages ni attaque est laissée telle quelle", () => {
  const [choice] = getWeaponChoices(actor(sword), "melee")
  const data = { skill: {}, dmg: {}, damageParts: [], additionalEffect: { active: false } }
  assert.deepEqual(applyWeaponToResolver(structuredClone(data), choice), data)
  assert.equal(usesWeapon(undefined), false)
})
