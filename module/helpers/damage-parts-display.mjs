import { DAMAGE_QUALITIES, DAMAGE_TYPES } from "../config/damage.mjs"

/**
 * Prépare l'affichage des composantes de dommages (cartes de chat et fenêtre de jet) : libellé et icône du type, qualités en texte.
 * Les qualités communes à toutes les composantes sont renvoyées à part, pour ne pas être répétées sur chacune.
 *
 * @param {Array<{ damageType?: string, qualities?: string[] }>} parts Composantes de dommages.
 * @returns {{ parts: Array<object>, commonQualitiesLabel: string }} Composantes avec `typeLabel`, `typeIcon` et `qualitiesLabel`.
 */
export function formatDamageParts(parts) {
  const list = parts ?? []
  const common = (list[0]?.qualities ?? []).filter((quality) => list.every((part) => (part.qualities ?? []).includes(quality)))
  const formatQualities = (qualities) => qualities.map((id) => (DAMAGE_QUALITIES[id] ? game.i18n.localize(DAMAGE_QUALITIES[id].label) : id)).join(" · ")

  return {
    parts: list.map((part) => {
      const type = DAMAGE_TYPES[part.damageType]
      return {
        ...part,
        typeLabel: type ? game.i18n.localize(type.label) : (part.damageType ?? ""),
        typeIcon: type?.icon ?? "",
        qualitiesLabel: formatQualities((part.qualities ?? []).filter((quality) => !common.includes(quality))),
      }
    }),
    commonQualitiesLabel: formatQualities(common),
  }
}
