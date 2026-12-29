import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

const lang = JSON.parse(readFileSync(new URL("../lang/fr.json", import.meta.url)))
globalThis.game = { i18n: { localize: (key) => key.split(".").reduce((node, part) => node?.[part], lang) ?? key } }

const { buildDefenseBadges } = await import("../module/helpers/defense-badges.mjs")

test("aucune défense : aucune étiquette", () => {
  assert.deepEqual(buildDefenseBadges({ reductions: [], rows: [{ mode: "immunities", pills: [] }] }), [])
})

test("un seul élément est nommé, plusieurs sont comptés", () => {
  const badges = buildDefenseBadges({
    reductions: [{ text: "Feu 5" }],
    rows: [
      { mode: "resistances", pills: [{ text: "Froid" }, { text: "Acide", tooltip: "Actif via : Anneau" }] },
      { mode: "immunities", pills: [{ text: "Poison" }] },
      { mode: "vulnerabilities", pills: [] },
    ],
  })
  assert.deepEqual(
    badges.map((badge) => badge.text),
    ["RD : Feu 5", "Résist. (2)", "Immun. : Poison"],
  )
  assert.equal(badges[1].tooltip, "<strong>Résistances (÷2)</strong><p>Froid<br>Acide — Actif via : Anneau</p>")
})

test("un élément seul au nom long est compté", () => {
  const [badge] = buildDefenseBadges({ rows: [{ mode: "resistances", pills: [{ text: "Tous physiques (sauf Argent)" }] }] })
  assert.equal(badge.text, "Résist. (1)")
  assert.match(badge.tooltip, /Tous physiques \(sauf Argent\)/)
})

test("une note complète l'infobulle sans être comptée, et ne suffit pas à afficher l'étiquette", () => {
  const note = { text: "max avec RD globale", isNote: true }
  const [badge] = buildDefenseBadges({ reductions: [{ text: "Feu 5" }, note] })
  assert.equal(badge.text, "RD : Feu 5")
  assert.match(badge.tooltip, /Feu 5<br>max avec RD globale/)
  assert.deepEqual(buildDefenseBadges({ reductions: [note] }), [])
})

test("le texte libre est échappé dans l'infobulle", () => {
  const [badge] = buildDefenseBadges({ rows: [{ mode: "immunities", pills: [{ text: "<img src=x>" }] }] })
  assert.match(badge.tooltip, /&lt;img src=x&gt;/)
})
