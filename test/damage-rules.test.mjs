import test from "node:test"
import assert from "node:assert/strict"
import { normalizeDamageType, normalizeDamageParts, expandGroupTargets, applyCriticalToParts, mergeDamageDefenses, computeEffectiveDamage } from "../module/helpers/damage-rules.mjs"

test("normalizeDamageType gère les alias historiques des compendiums", () => {
  assert.deepEqual(normalizeDamageType("impact"), { type: "bludgeoning", extraQualities: [] })
  assert.deepEqual(normalizeDamageType("ice"), { type: "cold", extraQualities: [] })
  assert.deepEqual(normalizeDamageType("magic"), { type: "", extraQualities: ["magic"] })
  assert.deepEqual(normalizeDamageType("disease"), { type: "disease", extraQualities: [] })
  assert.deepEqual(normalizeDamageType(""), { type: "", extraQualities: [] })
})

test("critique physique COF2 : double la base mais pas les dés bonus (COF2 p. 213)", () => {
  // Exemple du livre : Wilibert inflige 1d6+3 (ici 7) + Attaque sournoise 3d4° (ici 8) → (7 × 2) + 8 = 22
  const parts = normalizeDamageParts({
    parts: [
      { label: "Rapière", formula: "1d6+3", total: 7, damageType: "piercing", isBonusDice: false },
      { label: "Attaque sournoise", formula: "3d4°", total: 8, damageType: "piercing", isBonusDice: true },
    ],
  })
  const res = computeEffectiveDamage({
    parts,
    isCritical: true,
    actionType: "melee",
    cof2Critical: true,
  })
  assert.equal(res.finalDamage, 22)
  assert.equal(res.breakdown[0].doubled, true)
  assert.equal(res.breakdown[1].doubled, false)
})

test("critique sur sort COF2 : pas de doublement, ajout de +1d4° du même type (COF2 p. 213)", () => {
  const parts = normalizeDamageParts({
    parts: [{ label: "Flèche de feu", formula: "3d6", total: 11, damageType: "fire", isBonusDice: false }],
  })
  const res = computeEffectiveDamage({
    parts,
    isCritical: true,
    actionType: "spell",
    spellCritTotal: 4,
    cof2Critical: true,
  })
  assert.equal(res.finalDamage, 15)
  assert.equal(res.breakdown.length, 2)
  assert.equal(res.breakdown[1].damageType, "fire")
  assert.ok(res.breakdown[1].qualities.includes("magic"))
})

test("sort opposé ou touche automatique : pas de critique de sort", () => {
  const parts = normalizeDamageParts({
    parts: [{ formula: "2d6", total: 9, damageType: "fire" }],
  })
  const res = computeEffectiveDamage({
    parts,
    isCritical: true,
    actionType: "spell",
    isOpposedOrAuto: true,
    spellCritTotal: 4,
    cof2Critical: true,
  })
  assert.equal(res.finalDamage, 9)
})

test("cof2Critical = false (COC2/CTH) : aucun doublement ni +1d4°", () => {
  const parts = normalizeDamageParts({
    parts: [{ formula: "1d8+4", total: 12, damageType: "slashing" }],
  })
  const res = computeEffectiveDamage({
    parts,
    isCritical: true,
    actionType: "melee",
    cof2Critical: false,
  })
  assert.equal(res.finalDamage, 12)
})

test("ordre COF2 p. 219 : RD d'abord puis Résistance ÷2, plancher à 1 DM", () => {
  // Élémentaire d'eau : RD 3 + résistant physiques sauf magique, reçoit 11 DM tranchants non magiques → (11 - 3) / 2 = 4
  const defenses = mergeDamageDefenses({
    globalDr: 3,
    resistances: ["slashing", "piercing", "bludgeoning"],
    resistanceBypasses: ["magic"],
  })
  const res = computeEffectiveDamage({
    parts: [{ total: 11, damageType: "slashing" }],
    defenses,
  })
  assert.equal(res.finalDamage, 4)

  // Même attaque mais avec arme magique : RD 3 s'applique (11 - 3 = 8), la résistance est contournée
  const resMagic = computeEffectiveDamage({
    parts: [{ total: 11, damageType: "slashing", qualities: ["magic"] }],
    defenses,
  })
  assert.equal(resMagic.finalDamage, 8)
  assert.ok(resMagic.badges.some((b) => b.kind === "resistanceBypassed"))

  // Plancher à 1 DM quand la RD dépasse les DM (COF2 p. 261 : Squelette RD 5 froid reçoit 4 DM froid → 1 DM)
  const skeletonDefenses = mergeDamageDefenses({
    drByType: { cold: 5 },
    resistances: ["slashing", "piercing"],
  })
  const resCold = computeEffectiveDamage({
    parts: [{ total: 4, damageType: "cold" }],
    defenses: skeletonDefenses,
  })
  assert.equal(resCold.finalDamage, 1)
})

test("RD retranchée une seule fois du total de l'attaque", () => {
  const sneak = [
    { total: 8, damageType: "slashing" },
    { total: 8, damageType: "slashing", isBonusDice: true },
  ]
  const total = (parts, defenses) => computeEffectiveDamage({ parts, defenses: mergeDamageDefenses(defenses) }).finalDamage
  assert.equal(total(sneak, { globalDr: 10 }), 6)
  assert.equal(total(sneak, { drByType: { slashing: 5 } }), 11)
  // Ce que la première composante ne consomme pas passe à la suivante, dans les deux sens
  const burning = [
    { total: 3, damageType: "slashing" },
    { total: 10, damageType: "fire" },
  ]
  assert.equal(total(burning, { globalDr: 10 }), 3)
  assert.equal(total([...burning].reverse(), { globalDr: 10 }), 3)
  // 1 DM minimum par attaque, pas par composante ; un seul arrondi pour un même type
  assert.equal(total(sneak, { globalDr: 50 }), 1)
  assert.equal(total([{ total: 7, damageType: "slashing" }, { total: 5, damageType: "slashing" }], { resistances: ["slashing"] }), 6)
})

test("immunité annule totalement les DM (0 DM, sans plancher à 1)", () => {
  const defenses = mergeDamageDefenses({ immunities: ["fire"] })
  const res = computeEffectiveDamage({
    parts: [{ total: 18, damageType: "fire" }],
    defenses,
  })
  assert.equal(res.finalDamage, 0)
  assert.ok(res.badges.some((b) => b.kind === "immune"))
})

test("bestiaire COF2 : Vampire, Fantôme, Momie, Barghest, Zombie et Licorne", () => {
  // Vampire : RD 10 sauf argent et feu + RD 5 froid
  const vampire = mergeDamageDefenses({ globalDr: 10, drByType: { cold: 5 }, drBypasses: ["silver", "fire"] })
  assert.equal(computeEffectiveDamage({ parts: [{ total: 14, damageType: "slashing" }], defenses: vampire }).finalDamage, 4)
  assert.equal(computeEffectiveDamage({ parts: [{ total: 14, damageType: "slashing", qualities: ["silver"] }], defenses: vampire }).finalDamage, 14)
  assert.equal(computeEffectiveDamage({ parts: [{ total: 14, damageType: "fire" }], defenses: vampire }).finalDamage, 14)
  // Attaque composite du Vampire ancien (épée + froid) contre un autre Vampire : RD 10 contournée par argent, RD 5 froid reste active
  const composite = [
    { total: 12, damageType: "slashing", qualities: ["silver"] },
    { total: 6, damageType: "cold", qualities: ["silver"] }, // les qualités de l'arme valent pour toutes ses composantes
  ]
  assert.equal(computeEffectiveDamage({ parts: composite, defenses: vampire }).finalDamage, 13)

  // Fantôme : RD 5 sauf magie + RD 5 froid (même magique)
  const ghost = mergeDamageDefenses({ globalDr: 5, drByType: { cold: 5 }, drBypasses: ["magic"] })
  assert.equal(computeEffectiveDamage({ parts: [{ total: 8, damageType: "cold", qualities: ["magic"] }], defenses: ghost }).finalDamage, 3)

  // Barghest : RD 5 sauf feu et béni/sacré
  const barghest = mergeDamageDefenses({ globalDr: 5, drBypasses: ["fire", "blessed"] })
  assert.equal(computeEffectiveDamage({ parts: [{ total: 10, damageType: "bludgeoning", qualities: ["blessed"] }], defenses: barghest }).finalDamage, 10)

  assert.equal(computeEffectiveDamage({ parts: [{ total: 10, damageType: "sacred" }], defenses: barghest }).finalDamage, 10)

  // Licorne : RD 5 sauf fer froid + vulnérable fer froid (×2)
  const unicorn = mergeDamageDefenses({ globalDr: 5, drBypasses: ["coldIron"], vulnerabilities: ["coldIron"] })
  assert.equal(computeEffectiveDamage({ parts: [{ total: 8, damageType: "piercing" }], defenses: unicorn }).finalDamage, 3)
  assert.equal(computeEffectiveDamage({ parts: [{ total: 8, damageType: "piercing", qualities: ["coldIron"] }], defenses: unicorn }).finalDamage, 16)

  // Zombie : résistant perforant et contondant, normal contre tranchant
  const zombie = mergeDamageDefenses({ resistances: ["piercing", "bludgeoning"] })
  assert.equal(computeEffectiveDamage({ parts: [{ total: 9, damageType: "bludgeoning" }], defenses: zombie }).finalDamage, 5)
  assert.equal(computeEffectiveDamage({ parts: [{ total: 9, damageType: "slashing" }], defenses: zombie }).finalDamage, 9)
})

test("résistance et vulnérabilité simultanées s'annulent", () => {
  const defenses = mergeDamageDefenses({ resistances: ["fire"], vulnerabilities: ["fire"] })
  const res = computeEffectiveDamage({ parts: [{ total: 9, damageType: "fire" }], defenses })
  assert.equal(res.finalDamage, 9)
})

test("mergeDamageDefenses étend allPhysical, allElemental et le pont poisonImmunity", () => {
  assert.deepEqual(expandGroupTargets(["allPhysical"]), ["slashing", "piercing", "bludgeoning"])
  const merged = mergeDamageDefenses({
    globalDr: 2,
    modifiers: {
      reductions: [{ target: "allPhysical", value: 3 }],
      resistances: ["allElemental"],
      hasPoisonImmunityState: true,
    },
  })
  assert.equal(merged.globalDr, 2)
  assert.equal(merged.drByType.slashing, 3)
  assert.equal(merged.drByType.piercing, 3)
  assert.equal(merged.drByType.bludgeoning, 3)
  assert.ok(merged.resistances.includes("fire"))
  assert.ok(merged.resistances.includes("lightning"))
  assert.ok(merged.immunities.includes("poison"))
})

test("immunité avec contournement (« sauf magique ») : 0 sans magie, plein avec qualité magic", () => {
  const defenses = mergeDamageDefenses({
    immunities: ["allPhysical"],
    immunityBypasses: ["magic"],
  })

  const nonMagic = computeEffectiveDamage({
    parts: [{ total: 10, damageType: "slashing", qualities: [] }],
    defenses,
  })
  assert.equal(nonMagic.finalDamage, 0)
  assert.deepEqual(nonMagic.badges.map((b) => b.kind), ["immune"])

  const withMagic = computeEffectiveDamage({
    parts: [{ total: 10, damageType: "slashing", qualities: ["magic"] }],
    defenses,
  })
  assert.equal(withMagic.finalDamage, 10)
  assert.deepEqual(withMagic.badges.map((b) => b.kind), ["immunityBypassed"])
})

test("exceptions séparées par groupe (physique sauf magique mais élémentaire conservé)", () => {
  const resDefenses = mergeDamageDefenses({
    resistances: ["allPhysical", "fire"],
    resistanceBypassesByGroup: { physical: ["magic"] },
  })
  const resHit = computeEffectiveDamage({
    parts: [
      { total: 6, damageType: "slashing", qualities: ["magic"] },
      { total: 6, damageType: "fire", qualities: ["magic"] },
    ],
    defenses: resDefenses,
  })
  assert.equal(resHit.finalDamage, 9)
  assert.deepEqual(resHit.badges.map((b) => `${b.kind}:${b.type}`), ["resistanceBypassed:slashing", "resistant:fire"])

  const immDefenses = mergeDamageDefenses({
    immunities: ["allPhysical", "fire"],
    immunityBypassesByGroup: { physical: ["magic"] },
  })
  const immHit = computeEffectiveDamage({
    parts: [
      { total: 6, damageType: "slashing", qualities: ["magic"] },
      { total: 6, damageType: "fire", qualities: ["magic"] },
    ],
    defenses: immDefenses,
  })
  assert.equal(immHit.finalDamage, 6)
  assert.deepEqual(immHit.badges.map((b) => `${b.kind}:${b.type}`), ["immunityBypassed:slashing", "immune:fire"])
})

test("allocation commutative de la RD avec résistance, vulnérabilité et contournement", () => {
  const dmg = (parts, defenses) => computeEffectiveDamage({ parts, defenses: mergeDamageDefenses(defenses) })

  // RD globale + résistance : les DM normaux (×1) absorbent la RD avant les résistés (÷2)
  const resAttack = [
    { total: 10, damageType: "slashing" },
    { total: 10, damageType: "fire" },
  ]
  const resDefenses = { globalDr: 10, resistances: ["fire"] }
  assert.equal(dmg(resAttack, resDefenses).finalDamage, 5)
  assert.equal(dmg([...resAttack].reverse(), resDefenses).finalDamage, 5)

  // RD globale + vulnérabilité : les DM vulnérables (×2) absorbent la RD avant les normaux (×1)
  const vulnDefenses = { globalDr: 10, vulnerabilities: ["fire"] }
  assert.equal(dmg(resAttack, vulnDefenses).finalDamage, 10)
  assert.equal(dmg([...resAttack].reverse(), vulnDefenses).finalDamage, 10)

  // RD par type + bypass de la RD globale : la composante qui contourne la RD globale consomme drByType en priorité
  const bypassAttack = [
    { total: 4, damageType: "slashing", qualities: [] },
    { total: 6, damageType: "slashing", qualities: ["magic"] },
  ]
  const bypassDefenses = { globalDr: 10, drBypasses: ["magic"], drByType: { slashing: 5 } }
  assert.equal(dmg(bypassAttack, bypassDefenses).finalDamage, 1)
  assert.equal(dmg([...bypassAttack].reverse(), bypassDefenses).finalDamage, 1)

  // Attaque mixte bypass / non-bypass contre Vampire (RD 10 sauf argent et feu)
  const vampire = { globalDr: 10, drByType: { cold: 5 }, drBypasses: ["silver", "fire"] }
  const mixedVampire = [
    { total: 8, damageType: "slashing" },
    { total: 8, damageType: "fire" },
  ]
  assert.equal(dmg(mixedVampire, vampire).finalDamage, 8)
  assert.equal(dmg([...mixedVampire].reverse(), vampire).finalDamage, 8)
})

test("badge dr absent si drByType absorbe 100 %, immunité partielle + RD, DM négatifs et ordre du breakdown", () => {
  // Fantôme : 4 cold non magique entièrement absorbé par drByType.cold = 5 → pas de badge dr global
  const ghost = mergeDamageDefenses({ globalDr: 5, drByType: { cold: 5 }, drBypasses: ["magic"] })
  const ghostHit = computeEffectiveDamage({ parts: [{ total: 4, damageType: "cold" }], defenses: ghost })
  assert.equal(ghostHit.finalDamage, 1)
  assert.ok(ghostHit.badges.some((b) => b.kind === "drTyped" && b.type === "cold"))
  assert.ok(!ghostHit.badges.some((b) => b.kind === "dr"))

  // Immunité partielle + composante absorbée par RD → 1 DM minimum
  const partialImm = computeEffectiveDamage({
    parts: [
      { total: 10, damageType: "fire" },
      { total: 4, damageType: "slashing" },
    ],
    defenses: mergeDamageDefenses({ immunities: ["fire"], globalDr: 10 }),
  })
  assert.equal(partialImm.finalDamage, 1)

  // DM négatifs → 0 DM (pas de transformation en +1 par Math.abs)
  const negHit = computeEffectiveDamage({ parts: [{ total: -1, damageType: "slashing" }] })
  assert.equal(negHit.finalDamage, 0)

  // Préservation de l'ordre d'origine dans breakdown même après regroupement / tri
  const ordered = computeEffectiveDamage({
    parts: [
      { label: "A", total: 7, damageType: "slashing" },
      { label: "B", total: 4, damageType: "fire" },
      { label: "C", total: 5, damageType: "slashing" },
    ],
    defenses: mergeDamageDefenses({ globalDr: 5 }),
  })
  assert.deepEqual(ordered.breakdown.map((b) => b.label), ["A", "B", "C"])
})

test("sacred fusionne avec blessed et contourne RD, résistance et immunité", () => {
  // Fusion { sacred } + { sacred, ["blessed"] } : un seul arrondi sur résistance (5 + 5 → 5)
  const mergedSacred = computeEffectiveDamage({
    parts: [
      { total: 5, damageType: "sacred" },
      { total: 5, damageType: "sacred", qualities: ["blessed"] },
    ],
    defenses: mergeDamageDefenses({ resistances: ["sacred"] }),
  })
  assert.equal(mergedSacred.finalDamage, 5)
  assert.deepEqual(mergedSacred.breakdown[0].qualities, [])

  // Badge drBypassed pour sacred contre RD sauf blessed
  const drHit = computeEffectiveDamage({
    parts: [{ total: 10, damageType: "sacred" }],
    defenses: mergeDamageDefenses({ globalDr: 5, drBypasses: ["blessed"] }),
  })
  assert.equal(drHit.finalDamage, 10)
  assert.ok(drHit.badges.some((b) => b.kind === "drBypassed"))

  // Résistance avec contournement blessed
  const resHit = computeEffectiveDamage({
    parts: [{ total: 10, damageType: "sacred" }],
    defenses: mergeDamageDefenses({ resistances: ["sacred"], resistanceBypasses: ["blessed"] }),
  })
  assert.equal(resHit.finalDamage, 10)
  assert.ok(resHit.badges.some((b) => b.kind === "resistanceBypassed" && b.type === "sacred"))

  // Immunité avec contournement blessed
  const immHit = computeEffectiveDamage({
    parts: [{ total: 10, damageType: "sacred" }],
    defenses: mergeDamageDefenses({ immunities: ["sacred"], immunityBypasses: ["blessed"] }),
  })
  assert.equal(immHit.finalDamage, 10)
  assert.ok(immHit.badges.some((b) => b.kind === "immunityBypassed" && b.type === "sacred"))

  // Vulnérabilité blessed déclenchée par sacred
  const vulnHit = computeEffectiveDamage({
    parts: [{ total: 10, damageType: "sacred" }],
    defenses: mergeDamageDefenses({ vulnerabilities: ["blessed"] }),
  })
  assert.equal(vulnHit.finalDamage, 20)
  assert.ok(vulnHit.badges.some((b) => b.kind === "vulnerable" && b.type === "blessed"))
})
