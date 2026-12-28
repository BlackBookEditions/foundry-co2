import test from "node:test"
import assert from "node:assert/strict"

import { buildMartialCategoryChoices } from "../module/helpers/martial-category.mjs"

const weapons = [{ key: "longSword", label: "Épée longue" }]
const armors = [{ key: "leather", label: "Cuir" }]
const known = [...weapons, ...armors]

test("une catégorie connue n'ajoute rien à la liste", () => {
  assert.deepEqual(buildMartialCategoryChoices(weapons, "longSword", known, "?"), { longSword: "Épée longue" })
})

test("une catégorie vide n'ajoute rien à la liste", () => {
  assert.deepEqual(buildMartialCategoryChoices(weapons, "", known, "?"), { longSword: "Épée longue" })
})

test("une catégorie inconnue est conservée, que la liste soit vide ou non", () => {
  assert.deepEqual(buildMartialCategoryChoices([], "longSword", [], "longSword (inconnue)"), { longSword: "longSword (inconnue)" })
  assert.deepEqual(buildMartialCategoryChoices(weapons, "handgun", known, "handgun (inconnue)"), { longSword: "Épée longue", handgun: "handgun (inconnue)" })
})

test("une catégorie d'un autre type d'équipement n'est pas conservée", () => {
  assert.deepEqual(buildMartialCategoryChoices(armors, "longSword", known, "?"), { leather: "Cuir" })
})
