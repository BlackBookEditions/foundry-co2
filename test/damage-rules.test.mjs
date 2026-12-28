import test from "node:test"
import assert from "node:assert/strict"
import {
  normalizeDamageType,
  normalizeDamageParts,
  expandGroupTargets,
  applyCriticalToParts,
  mergeDamageDefenses,
  computeEffectiveDamage,
  roundPartTotals,
  isDrRelevant,
} from "../module/helpers/damage-rules.mjs"

test("normalizeDamageType gère les alias historiques des compendiums", () => {
  assert.deepEqual(normalizeDamageType("impact"), { type: "bludgeoning", extraQualities: [] })
  assert.deepEqual(normalizeDamageType("ice"), { type: "cold", extraQualities: [] })
  assert.deepEqual(normalizeDamageType("magic"), { type: "", extraQualities: ["magic"] })
  assert.deepEqual(normalizeDamageType("disease"), { type: "disease", extraQualities: [] })
  assert.deepEqual(normalizeDamageType("putrid"), { type: "disease", extraQualities: [] })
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
  assert.equal(
    total(
      [
        { total: 7, damageType: "slashing" },
        { total: 5, damageType: "slashing" },
      ],
      { resistances: ["slashing"] },
    ),
    6,
  )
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

  // Fantôme : RD 5 sauf magie + RD 5 froid (même magique), non cumulables (Bestiaire p. 99)
  const ghost = mergeDamageDefenses({ globalDr: 5, drByType: { cold: 5 }, drBypasses: ["magic"], stackTypedDr: false })
  assert.equal(computeEffectiveDamage({ parts: [{ total: 8, damageType: "cold", qualities: ["magic"] }], defenses: ghost }).finalDamage, 3)
  assert.equal(computeEffectiveDamage({ parts: [{ total: 8, damageType: "cold" }], defenses: ghost }).finalDamage, 3)

  // Vampire avec stackTypedDr: false (COF2 p. 299 : RD 10 sauf argent/feu ne s'ajoute pas à RD 5 froid des morts-vivants)
  const vampireExact = mergeDamageDefenses({ globalDr: 10, drByType: { cold: 5 }, drBypasses: ["silver", "fire"], stackTypedDr: false })
  assert.equal(computeEffectiveDamage({ parts: [{ total: 14, damageType: "cold" }], defenses: vampireExact }).finalDamage, 4)
  assert.equal(computeEffectiveDamage({ parts: [{ total: 14, damageType: "cold", qualities: ["silver"] }], defenses: vampireExact }).finalDamage, 9)
  assert.equal(
    computeEffectiveDamage({
      parts: [
        { total: 8, damageType: "slashing" },
        { total: 8, damageType: "cold" },
      ],
      defenses: vampireExact,
    }).finalDamage,
    6,
  )

  // Démon (COF2 p. 278, Bestiaire p. 66) : RD 5 physiques sauf magie + RD 10 feu et acide (sans affecter la foudre ni cumuler sur le feu non magique)
  const demon = mergeDamageDefenses({
    drByType: { slashing: 5, piercing: 5, bludgeoning: 5, fire: 10, acid: 10 },
    drBypassesByGroup: { physical: ["magic"] },
  })
  assert.equal(computeEffectiveDamage({ parts: [{ total: 9, damageType: "slashing" }], defenses: demon }).finalDamage, 4)
  assert.equal(computeEffectiveDamage({ parts: [{ total: 9, damageType: "slashing", qualities: ["magic"] }], defenses: demon }).finalDamage, 9)
  assert.equal(computeEffectiveDamage({ parts: [{ total: 9, damageType: "lightning", qualities: ["magic"] }], defenses: demon }).finalDamage, 9)
  assert.equal(computeEffectiveDamage({ parts: [{ total: 14, damageType: "fire" }], defenses: demon }).finalDamage, 4)

  // Dryade / Licorne (COF2 p. 290, Bestiaire p. 87) : RD 5 sur les armes hors fer froid + vulnérable fer froid (les sorts ne subissent pas la RD 5)
  const dryad = mergeDamageDefenses({
    drByType: { slashing: 5, piercing: 5, bludgeoning: 5 },
    drBypassesByGroup: { physical: ["coldIron"] },
    vulnerabilities: ["coldIron"],
  })
  assert.equal(computeEffectiveDamage({ parts: [{ total: 8, damageType: "piercing" }], defenses: dryad }).finalDamage, 3)
  assert.equal(computeEffectiveDamage({ parts: [{ total: 8, damageType: "piercing", qualities: ["coldIron"] }], defenses: dryad }).finalDamage, 16)
  assert.equal(computeEffectiveDamage({ parts: [{ total: 8, damageType: "fire", qualities: ["magic"] }], defenses: dryad }).finalDamage, 8)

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
  const mergedDisease = mergeDamageDefenses({ modifiers: { hasDiseaseImmunityState: true } })
  assert.ok(mergedDisease.immunities.includes("disease"))
})

test("résistance et immunité sur qualité (Armure animée, Golem de glace) et contournement mental (Colossal)", () => {
  // Armure animée (Bestiaire p. 41) : divise par 2 tous les DM des sorts (qualité spell), pas ceux des armes magiques
  const animatedArmor = mergeDamageDefenses({ resistances: ["spell"] })
  assert.equal(computeEffectiveDamage({ parts: [{ total: 9, damageType: "fire", qualities: ["spell"] }], defenses: animatedArmor }).finalDamage, 5)
  assert.equal(computeEffectiveDamage({ parts: [{ total: 9, damageType: "slashing" }], defenses: animatedArmor }).finalDamage, 9)
  assert.equal(computeEffectiveDamage({ parts: [{ total: 9, damageType: "slashing", qualities: ["magic"] }], defenses: animatedArmor }).finalDamage, 9)

  // Golem de glace (Bestiaire p. 112) : immunisé à toutes les magies, sauf sorts de feu qui infligent DM × 2
  const iceGolem = mergeDamageDefenses({
    immunities: ["spell"],
    immunityBypassesByGroup: { qualities: ["fire"] },
    vulnerabilities: ["fire"],
  })
  assert.equal(computeEffectiveDamage({ parts: [{ total: 10, damageType: "lightning", qualities: ["spell"] }], defenses: iceGolem }).finalDamage, 0)
  const iceGolemFire = computeEffectiveDamage({ parts: [{ total: 10, damageType: "fire", qualities: ["spell"] }], defenses: iceGolem })
  assert.equal(iceGolemFire.finalDamage, 20)
  assert.ok(iceGolemFire.badges.some((b) => b.kind === "immunityBypassed" && b.type === "spell"))
  assert.ok(iceGolemFire.badges.some((b) => b.kind === "vulnerable" && b.type === "fire"))
  assert.equal(computeEffectiveDamage({ parts: [{ total: 10, damageType: "slashing" }], defenses: iceGolem }).finalDamage, 10)
  assert.equal(computeEffectiveDamage({ parts: [{ total: 10, damageType: "slashing", qualities: ["magic"] }], defenses: iceGolem }).finalDamage, 10)

  // Un sort est magique : il contourne « RD sauf magie » (COF2 p. 219), l'inverse n'est pas vrai
  const wraith = mergeDamageDefenses({ globalDr: 7, drBypasses: ["magic"] })
  assert.equal(computeEffectiveDamage({ parts: [{ total: 10, damageType: "cold", qualities: ["spell"] }], defenses: wraith }).finalDamage, 10)

  // Créature colossale (Bestiaire p. 206) : RD 6 contre tous les types de DM, sauf attaque mentale
  const colossal = mergeDamageDefenses({ globalDr: 6, drBypasses: ["mental"] })
  assert.equal(computeEffectiveDamage({ parts: [{ total: 10, damageType: "slashing" }], defenses: colossal }).finalDamage, 4)
  assert.equal(computeEffectiveDamage({ parts: [{ total: 10, damageType: "mental" }], defenses: colossal }).finalDamage, 10)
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
  assert.deepEqual(
    nonMagic.badges.map((b) => b.kind),
    ["immune"],
  )

  const withMagic = computeEffectiveDamage({
    parts: [{ total: 10, damageType: "slashing", qualities: ["magic"] }],
    defenses,
  })
  assert.equal(withMagic.finalDamage, 10)
  assert.deepEqual(
    withMagic.badges.map((b) => b.kind),
    ["immunityBypassed"],
  )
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
  assert.deepEqual(
    resHit.badges.map((b) => `${b.kind}:${b.type}`),
    ["resistanceBypassed:slashing", "resistant:fire"],
  )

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
  assert.deepEqual(
    immHit.badges.map((b) => `${b.kind}:${b.type}`),
    ["immunityBypassed:slashing", "immune:fire"],
  )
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
  assert.deepEqual(
    ordered.breakdown.map((b) => b.label),
    ["A", "B", "C"],
  )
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

test("manualMultiplier : 0, 0.5 (avant RD + résistance + regroupement), 2 et -1 (soin)", () => {
  const parts = [{ total: 10, damageType: "fire" }]
  const defenses = mergeDamageDefenses({ globalDr: 3, resistances: ["fire"], immunities: ["poison"] })

  // ×0 : aucun DM, aucun breakdown, aucun badge
  const zero = computeEffectiveDamage({ parts, defenses, manualMultiplier: 0 })
  assert.equal(zero.finalDamage, 0)
  assert.deepEqual(zero.breakdown, [])
  assert.deepEqual(zero.badges, [])

  // ×0.5 avant RD puis résistance : ceil(10 × 0.5) = 5 → 5 - 3 = 2 → ceil(2 / 2) = 1
  const half = computeEffectiveDamage({ parts, defenses, manualMultiplier: 0.5 })
  assert.equal(half.finalDamage, 1)

  // ×0.5 avec regroupement sur un même type : ceil((7 + 5) × 0.5) = 6 → 6 - 2 = 4 → ceil(4 / 2) = 2
  const groupedHalf = computeEffectiveDamage({
    parts: [
      { total: 7, damageType: "slashing" },
      { total: 5, damageType: "slashing" },
    ],
    defenses: mergeDamageDefenses({ globalDr: 2, resistances: ["slashing"] }),
    manualMultiplier: 0.5,
  })
  assert.equal(groupedHalf.finalDamage, 2)

  // ×2 manuel avant RD : ceil(6 × 2) - 2 = 10
  const doubled = computeEffectiveDamage({
    parts: [{ total: 6, damageType: "fire" }],
    defenses: mergeDamageDefenses({ globalDr: 2 }),
    manualMultiplier: 2,
  })
  assert.equal(doubled.finalDamage, 10)

  // -1 (soin) : ignore RD, résistance et immunité, aucun badge
  const healDefenses = mergeDamageDefenses({ globalDr: 5, resistances: ["fire"], immunities: ["fire"] })
  const heal = computeEffectiveDamage({ parts: [{ total: 8, damageType: "fire" }], defenses: healDefenses, manualMultiplier: -1 })
  assert.equal(heal.finalDamage, 8)
  assert.deepEqual(heal.breakdown, [])
  assert.deepEqual(heal.badges, [])

  const multiHeal = computeEffectiveDamage({
    parts: [
      { total: 5, damageType: "slashing" },
      { total: 4, damageType: "fire" },
    ],
    defenses: healDefenses,
    manualMultiplier: -1,
  })
  assert.equal(multiHeal.finalDamage, 9)

  // Un critique ne double pas le soin, et n'y ajoute pas le +1d4° des sorts
  const crit = { isCritical: true, cof2Critical: true, manualMultiplier: -1 }
  assert.equal(computeEffectiveDamage({ parts: [{ total: 8, damageType: "slashing" }], ...crit }).finalDamage, 8)
  assert.equal(computeEffectiveDamage({ parts: [{ total: 8, damageType: "fire" }], actionType: "spell", spellCritTotal: 3, ...crit }).finalDamage, 8)
})

test("isDrRelevant : la case RD n'a d'effet que si la RD change le résultat", () => {
  const relevant = (defenses, damageType, qualities = [], extra = {}) =>
    isDrRelevant({ parts: [{ total: 20, damageType, qualities }], defenses: mergeDamageDefenses(defenses), ...extra })
  // Squelette : RD 5 contre le froid seulement, la résistance n'est pas une RD
  const skeleton = { drByType: { cold: 5 }, resistances: ["slashing", "piercing"] }
  assert.equal(relevant(skeleton, "slashing"), false)
  assert.equal(relevant(skeleton, "cold"), true)
  // Vampire : RD 10 contournée par le feu et l'argent
  const vampire = { globalDr: 10, drBypasses: ["silver", "fire"] }
  assert.equal(relevant(vampire, "slashing"), true)
  assert.equal(relevant(vampire, "slashing", ["silver"]), false)
  // Soin et multiplicateur 0 : la RD ne joue pas
  assert.equal(relevant(vampire, "slashing", [], { manualMultiplier: -1 }), false)
  assert.equal(relevant(vampire, "slashing", [], { manualMultiplier: 0 }), false)
})

test("attaque assurée : un seul arrondi, sur le total de l'attaque (COF2 p. 216)", () => {
  // Arme 3 + sournoise 5 : (3 + 5) / 2 = 4, et non 2 + 3
  const halves = roundPartTotals([1.5, 2.5])
  assert.equal(halves[0] + halves[1], 4)
  // Total impair : arrondi au supérieur, une seule fois
  assert.deepEqual(roundPartTotals([1.5, 2]), [2, 2])
  assert.deepEqual(roundPartTotals([0.5]), [1])
  assert.equal(
    roundPartTotals([1.5, 1.5, 1.5]).reduce((sum, total) => sum + total, 0),
    5,
  )
  // Totaux entiers ou négatifs inchangés
  assert.deepEqual(roundPartTotals([7, 0, -2]), [7, 0, -2])
  assert.deepEqual(roundPartTotals([]), [])
})

test("applyDr = false ignore toute RD sans poser de badge dr/drTyped/drBypassed", () => {
  const defenses = mergeDamageDefenses({
    globalDr: 10,
    drByType: { slashing: 5 },
    drBypasses: ["magic"],
    immunities: ["poison"],
    resistances: ["fire"],
    vulnerabilities: ["cold"],
  })
  const res = computeEffectiveDamage({
    parts: [
      { total: 10, damageType: "slashing", qualities: ["magic"] },
      { total: 9, damageType: "fire" },
      { total: 4, damageType: "cold" },
      { total: 12, damageType: "poison" },
    ],
    defenses,
    applyDr: false,
  })
  assert.equal(res.finalDamage, 23)
  assert.ok(res.badges.some((b) => b.kind === "resistant" && b.type === "fire"))
  assert.ok(res.badges.some((b) => b.kind === "vulnerable" && b.type === "cold"))
  assert.ok(res.badges.some((b) => b.kind === "immune" && b.type === "poison"))
  assert.ok(!res.badges.some((b) => ["dr", "drTyped", "drBypassed"].includes(b.kind)))
})

test("attaque à 0 DM et dommages sans type (damageType vide)", () => {
  // 0 DM pur (sans formule de jet) : ne déclenche pas le plancher à 1 DM
  const zeroOnly = computeEffectiveDamage({
    parts: [{ total: 0, damageType: "slashing" }],
    defenses: mergeDamageDefenses({ globalDr: 5 }),
  })
  assert.equal(zeroOnly.finalDamage, 0)

  // Formule de jet réduite à 0 ou < 0 par un malus (COF2 p. 219 Gobelin 1d4-1, COC2 p. 114) : plancher à 1 DM sauf immunité
  const goblinZero = computeEffectiveDamage({
    parts: [{ formula: "1d4 - 1", total: 0, damageType: "slashing" }],
  })
  assert.equal(goblinZero.finalDamage, 1)
  assert.equal(goblinZero.breakdown[0].final, 1)

  const goblinNeg = computeEffectiveDamage({
    parts: [{ formula: "1d4 - 2", total: -1, damageType: "slashing" }],
  })
  assert.equal(goblinNeg.finalDamage, 1)

  const goblinImmune = computeEffectiveDamage({
    parts: [{ formula: "1d4 - 1", total: 0, damageType: "fire" }],
    defenses: mergeDamageDefenses({ immunities: ["fire"] }),
  })
  assert.equal(goblinImmune.finalDamage, 0)

  const noDamageFormulaZero = computeEffectiveDamage({
    parts: [{ formula: "0", total: 0, damageType: "slashing" }],
  })
  assert.equal(noDamageFormulaZero.finalDamage, 0)

  // minDamageAfterDr = false (COC2/CTH) : un gilet pare-balles absorbe 100 % des DM, mais le plancher pré-RD reste actif sans RD
  const vestAbsorbs = computeEffectiveDamage({
    parts: [{ formula: "1d8", total: 4, damageType: "piercing" }],
    defenses: mergeDamageDefenses({ globalDr: 8 }),
    minDamageAfterDr: false,
  })
  assert.equal(vestAbsorbs.finalDamage, 0)

  const coc2RatNoArmor = computeEffectiveDamage({
    parts: [{ formula: "1d2 - 2", total: -1, damageType: "piercing" }],
    defenses: mergeDamageDefenses({ globalDr: 0 }),
    minDamageAfterDr: false,
  })
  assert.equal(coc2RatNoArmor.finalDamage, 1)

  const coc2RatVsVest = computeEffectiveDamage({
    parts: [{ formula: "1d2 - 2", total: -1, damageType: "piercing" }],
    defenses: mergeDamageDefenses({ globalDr: 2 }),
    minDamageAfterDr: false,
  })
  assert.equal(coc2RatVsVest.finalDamage, 0)

  // 0 DM + composante positive absorbée par RD : plancher à 1 DM
  const zeroPlusPos = computeEffectiveDamage({
    parts: [
      { total: 0, damageType: "fire" },
      { total: 3, damageType: "slashing" },
    ],
    defenses: mergeDamageDefenses({ globalDr: 10 }),
  })
  assert.equal(zeroPlusPos.finalDamage, 1)

  // Sans type : subit globalDr, peut contourner/être vulnérable par qualité, ignore drByType/immunité/résistance par type
  const untypedDefenses = mergeDamageDefenses({
    globalDr: 5,
    drBypasses: ["magic"],
    drByType: { "": 99 },
    immunities: ["slashing"],
    resistances: ["slashing"],
    vulnerabilities: ["silver"],
  })
  assert.equal(computeEffectiveDamage({ parts: [{ total: 8, damageType: "" }], defenses: untypedDefenses }).finalDamage, 3)
  assert.equal(computeEffectiveDamage({ parts: [{ total: 8, damageType: "", qualities: ["magic"] }], defenses: untypedDefenses }).finalDamage, 8)
  assert.equal(computeEffectiveDamage({ parts: [{ total: 8, damageType: "", qualities: ["silver"] }], defenses: untypedDefenses }).finalDamage, 6)
})

test("cumul de défenses, cascade drByType + globalDr et commutativité sur groupes résistés", () => {
  // Immunité contournée + RD globale non contournée
  const immAndDr = computeEffectiveDamage({
    parts: [{ total: 10, damageType: "slashing", qualities: ["magic"] }],
    defenses: mergeDamageDefenses({ immunities: ["slashing"], immunityBypasses: ["magic"], globalDr: 4 }),
  })
  assert.equal(immAndDr.finalDamage, 6)
  assert.ok(immAndDr.badges.some((b) => b.kind === "immunityBypassed" && b.type === "slashing"))
  assert.ok(immAndDr.badges.some((b) => b.kind === "dr"))

  // Résistance sur le type + vulnérabilité sur une qualité s'annulent (×1, sans badge)
  const cancelResVuln = computeEffectiveDamage({
    parts: [{ total: 9, damageType: "slashing", qualities: ["silver"] }],
    defenses: mergeDamageDefenses({ resistances: ["slashing"], vulnerabilities: ["silver"] }),
  })
  assert.equal(cancelResVuln.finalDamage, 9)
  assert.ok(!cancelResVuln.badges.some((b) => b.kind === "resistant" || b.kind === "vulnerable"))
  assert.equal(cancelResVuln.breakdown[0].resistant, false)
  assert.equal(cancelResVuln.breakdown[0].vulnerable, false)

  // Cascade drByType + globalDr sur attaque mixte (symétrique)
  const cascadeParts = [
    { total: 4, damageType: "fire" },
    { total: 4, damageType: "slashing" },
  ]
  const cascadeDef = mergeDamageDefenses({ globalDr: 5, drByType: { fire: 3 } })
  const c1 = computeEffectiveDamage({ parts: cascadeParts, defenses: cascadeDef })
  const c2 = computeEffectiveDamage({ parts: [...cascadeParts].reverse(), defenses: cascadeDef })
  assert.equal(c1.finalDamage, 1)
  assert.equal(c2.finalDamage, 1)
  assert.ok(c1.badges.some((b) => b.kind === "drTyped" && b.type === "fire"))
  assert.ok(c1.badges.some((b) => b.kind === "dr"))

  // Composante résistée réduite à 0 par drByType + autre composante positive : pas de +1 fantôme
  const zeroAfterDr = computeEffectiveDamage({
    parts: [
      { total: 4, damageType: "fire" },
      { total: 10, damageType: "slashing" },
    ],
    defenses: mergeDamageDefenses({ drByType: { fire: 5 }, resistances: ["fire"] }),
  })
  assert.equal(zeroAfterDr.finalDamage, 10)

  // Commutativité de deux groupes résistés de parités différentes avec RD impaire
  const oddResParts = [
    { total: 3, damageType: "fire" },
    { total: 4, damageType: "cold" },
  ]
  const oddResDef = mergeDamageDefenses({ globalDr: 1, resistances: ["fire", "cold"] })
  const r1 = computeEffectiveDamage({ parts: oddResParts, defenses: oddResDef })
  const r2 = computeEffectiveDamage({ parts: [...oddResParts].reverse(), defenses: oddResDef })
  assert.equal(r1.finalDamage, 4)
  assert.equal(r2.finalDamage, 4)
})

test("critiques COF2 aux limites (magical, spellCritTotal = 0, fusion magie + résistance, bonus seuls)", () => {
  // actionType "magical" ajoute +1d4° du même type avec qualité magic
  const magicalCrit = computeEffectiveDamage({
    parts: [{ total: 8, damageType: "cold" }],
    isCritical: true,
    actionType: "magical",
    spellCritTotal: 3,
    cof2Critical: true,
  })
  assert.equal(magicalCrit.finalDamage, 11)
  assert.equal(magicalCrit.breakdown.length, 2)
  assert.equal(magicalCrit.breakdown[1].damageType, "cold")
  assert.ok(magicalCrit.breakdown[1].qualities.includes("magic"))

  // spellCritTotal = 0 : aucune composante ajoutée
  const zeroSpellCrit = computeEffectiveDamage({
    parts: [{ total: 8, damageType: "fire" }],
    isCritical: true,
    actionType: "spell",
    spellCritTotal: 0,
    cof2Critical: true,
  })
  assert.equal(zeroSpellCrit.finalDamage, 8)
  assert.equal(zeroSpellCrit.breakdown.length, 1)

  // Sort déjà magique + +1d4° magique face à une résistance : fusion et un seul arrondi (ceil((5 + 3) / 2) = 4)
  const mergedSpellCrit = computeEffectiveDamage({
    parts: [{ total: 5, damageType: "fire", qualities: ["magic"] }],
    defenses: mergeDamageDefenses({ resistances: ["fire"] }),
    isCritical: true,
    actionType: "spell",
    spellCritTotal: 3,
    cof2Critical: true,
  })
  assert.equal(mergedSpellCrit.finalDamage, 4)

  // Critique physique composé uniquement de dés bonus : rien n'est doublé
  const bonusOnlyCrit = computeEffectiveDamage({
    parts: [{ total: 7, damageType: "piercing", isBonusDice: true }],
    isCritical: true,
    actionType: "melee",
    cof2Critical: true,
  })
  assert.equal(bonusOnlyCrit.finalDamage, 7)
  assert.equal(bonusOnlyCrit.breakdown[0].doubled, false)
})

test("entrées sales, défenses dégénérées et groupes mixtes positif/négatif", () => {
  // normalizeDamageType
  assert.deepEqual(normalizeDamageType(null), { type: "", extraQualities: [] })
  assert.deepEqual(normalizeDamageType(undefined), { type: "", extraQualities: [] })
  assert.deepEqual(normalizeDamageType("  ice  "), { type: "cold", extraQualities: [] })
  assert.deepEqual(normalizeDamageType("frost", { frost: "cold" }), { type: "cold", extraQualities: [] })

  // normalizeDamageParts : fallback quand parts: []
  assert.deepEqual(normalizeDamageParts({ parts: [], fallbackType: "magic", fallbackTotal: 5 }), [
    { label: "", formula: "", total: 5, damageType: "", qualities: ["magic"], isBonusDice: false },
  ])
  // part.type, total: NaN, qualités dupliquées/vides
  assert.deepEqual(normalizeDamageParts({ parts: [{ type: "impact", total: Number.NaN, qualities: ["magic", "", "magic", null] }] }), [
    { label: "", formula: "", total: 0, damageType: "bludgeoning", qualities: ["magic"], isBonusDice: false },
  ])

  // mergeDamageDefenses : cumul fiche + modificateurs, valeurs <= 0 ignorées
  const merged = mergeDamageDefenses({
    drByType: { slashing: 2, fire: -3, cold: 0 },
    modifiers: {
      reductions: [
        { target: "slashing", value: 3 },
        { target: "fire", value: 0 },
        { target: "acid", value: -1 },
      ],
    },
  })
  assert.deepEqual(merged.drByType, { slashing: 5 })

  // Groupes mixtes positif / négatif du même type
  assert.equal(
    computeEffectiveDamage({
      parts: [
        { total: 5, damageType: "slashing" },
        { total: -2, damageType: "slashing" },
      ],
    }).finalDamage,
    3,
  )
  assert.equal(
    computeEffectiveDamage({
      parts: [
        { total: 2, damageType: "slashing" },
        { total: -5, damageType: "slashing" },
      ],
    }).finalDamage,
    0,
  )
})

test("cible « Tous les DM » : tous les types, les DM sans type et les sorts, sans se cumuler avec une autre résistance", () => {
  const compute = (defenses, damageType, qualities = []) =>
    computeEffectiveDamage({ parts: [{ total: 20, damageType, qualities }], defenses: mergeDamageDefenses(defenses), minDamageAfterDr: true })

  const halved = { modifiers: { resistances: ["allDamage"] } }
  for (const [type, qualities] of [["slashing"], ["fire", ["spell"]], ["falling"], [""]]) assert.equal(compute(halved, type, qualities).finalDamage, 10)
  assert.deepEqual(compute(halved, "slashing").badges, [{ kind: "resistant", type: "allDamage" }])

  // Une seule division par 2, et l'exception d'un groupe ne lève que la résistance de ce groupe
  const both = { resistances: ["slashing"], resistanceBypassesByGroup: { physical: ["silver"], qualities: ["silver"] }, modifiers: { resistances: ["allDamage"] } }
  assert.equal(compute(both, "slashing").finalDamage, 10)
  assert.equal(compute(both, "slashing", ["silver"]).finalDamage, 10)

  // La RD est retranchée avant la division
  assert.equal(compute({ globalDr: 5, ...halved }, "slashing").finalDamage, 8)
  assert.equal(compute({ modifiers: { immunities: ["allDamage"] } }, "").finalDamage, 0)
  assert.equal(compute({ modifiers: { vulnerabilities: ["allDamage"] } }, "").finalDamage, 40)
})
