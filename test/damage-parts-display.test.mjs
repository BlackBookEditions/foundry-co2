import test from "node:test"
import assert from "node:assert/strict"

import { formatDamageParts } from "../module/helpers/damage-parts-display.mjs"

globalThis.game = { i18n: { localize: (key) => key } }

test("une qualité commune à toutes les composantes n'est pas répétée sur chacune", () => {
  const { parts, commonQualitiesLabel } = formatDamageParts([
    { damageType: "slashing", qualities: ["magic"] },
    { damageType: "fire", qualities: ["magic", "silver"] },
  ])
  assert.equal(commonQualitiesLabel, "CO.damage.quality.magic")
  assert.deepEqual(
    parts.map((p) => p.qualitiesLabel),
    ["", "CO.damage.quality.silver"],
  )
})

test("une qualité absente d'une composante reste sur celles qui la portent", () => {
  const { parts, commonQualitiesLabel } = formatDamageParts([{ damageType: "slashing" }, { damageType: "fire", qualities: ["magic"] }])
  assert.equal(commonQualitiesLabel, "")
  assert.equal(parts[1].qualitiesLabel, "CO.damage.quality.magic")
})

test("un type inconnu garde son identifiant en texte, sans icône", () => {
  const { parts } = formatDamageParts([{ damageType: "fire" }, { damageType: "ombre" }, { damageType: "" }])
  assert.deepEqual(
    parts.map((p) => [p.typeLabel, Boolean(p.typeIcon)]),
    [
      ["CO.damage.fire", true],
      ["ombre", false],
      ["", false],
    ],
  )
  assert.deepEqual(formatDamageParts([]), { parts: [], commonQualitiesLabel: "" })
})
