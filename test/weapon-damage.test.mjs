import test from "node:test"
import assert from "node:assert/strict"
import { getWeaponDamageTraits } from "../module/helpers/weapon-damage.mjs"

const weapon = ({ damagetype = "slashing", damageQualities = [], dmg = { formula: "1d8 + @for" } } = {}) => ({
  system: { damagetype, damageQualities: new Set(damageQualities), weaponReferenceAction: { resolvers: [{ dmg }] } },
})
const none = { damageType: "", qualities: [] }

test("@arme.dmg reprend le type et les qualités de la première arme équipée", () => {
  const actor = { equippedWeapons: [weapon({ damageQualities: ["magic"] }), weapon({ damagetype: "piercing" })] }
  assert.deepEqual(getWeaponDamageTraits(actor, "@arme.dmg + 2d4°"), { damageType: "slashing", qualities: ["magic"] })
  assert.deepEqual(getWeaponDamageTraits(actor, "(@arme.dmg)*2"), { damageType: "slashing", qualities: ["magic"] })
})

test("le type et les qualités de l'action de l'arme passent avant le type de l'objet", () => {
  const actor = { equippedWeapons: [weapon({ damageQualities: ["magic"], dmg: { formula: "1d8", type: "fire", qualities: ["silver", "magic"] } })] }
  assert.deepEqual(getWeaponDamageTraits(actor, "@arme.dmg"), { damageType: "fire", qualities: ["silver", "magic"] })
})

test("sans arme équipée, les DM à mains nues sont contondants", () => {
  assert.deepEqual(getWeaponDamageTraits({ equippedWeapons: [] }, "@arme.dmg"), { damageType: "bludgeoning", qualities: [] })
})

test("rien n'est repris sans @arme.dmg, sans acteur ou d'une arme sans action", () => {
  const actor = { equippedWeapons: [weapon()] }
  for (const formula of ["1d4° + @for", "@arme.skill", "", undefined]) assert.deepEqual(getWeaponDamageTraits(actor, formula), none)
  assert.deepEqual(getWeaponDamageTraits(null, "@arme.dmg"), none)
  const bare = { equippedWeapons: [{ system: { damagetype: "", weaponReferenceAction: undefined } }] }
  assert.deepEqual(getWeaponDamageTraits(bare, "@arme.dmg"), none)
})
