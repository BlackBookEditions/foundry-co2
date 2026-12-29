const HTML_ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" }
const escapeHTML = (text) => String(text).replace(/[&<>"']/g, (character) => HTML_ENTITIES[character])

// Au-delà, le nom ferait passer les étiquettes sur plusieurs lignes : le nombre le remplace
const MAX_NAME_LENGTH = 14

/**
 * Résume les défenses d'un acteur en étiquettes compactes pour la « Vue actions » : une par sorte de défense renseignée,
 * avec le nom de l'élément s'il est seul et court, leur nombre sinon, et le détail en infobulle.
 *
 * @param {object} defenses
 * @param {Array<{ text: string, tooltip?: string, isNote?: boolean }>} defenses.reductions Pilules de RD (exceptions et RD par type, sans la valeur globale). Une note complète l'infobulle sans être comptée.
 * @param {Array<{ mode: string, pills: Array<{ text: string, tooltip?: string }> }>} defenses.rows Pilules des résistances, immunités et vulnérabilités.
 * @returns {Array<{ mode: string, text: string, tooltip: string }>} Étiquettes, vide si l'acteur n'a aucune défense. `tooltip` est du HTML échappé.
 */
export function buildDefenseBadges({ reductions = [], rows = [] } = {}) {
  const badges = []
  for (const { mode, pills } of [{ mode: "reductions", pills: reductions }, ...rows]) {
    const counted = pills.filter((pill) => !pill.isNote)
    if (counted.length === 0) continue
    const short = game.i18n.localize(`CO.damageTraits.${mode}.short`)
    const title = game.i18n.localize(`CO.damageTraits.${mode}.label`)
    const lines = pills.map((pill) => escapeHTML(pill.tooltip ? `${pill.text} — ${pill.tooltip}` : pill.text))
    badges.push({
      mode,
      text: counted.length === 1 && counted[0].text.length <= MAX_NAME_LENGTH ? `${short} : ${counted[0].text}` : `${short} (${counted.length})`,
      tooltip: `<strong>${escapeHTML(title)}</strong><p>${lines.join("<br>")}</p>`,
    })
  }
  return badges
}
