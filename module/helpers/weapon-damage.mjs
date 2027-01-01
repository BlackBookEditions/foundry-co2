/** Variable remplacée par les dommages de la première arme équipée (cf. `Utils.evaluateFormulaCustomValues`) */
const WEAPON_DAMAGE = "@arme.dmg"

/**
 * Type et qualités des DM d'une formule qui reprend les dommages de l'arme (`@arme.dmg`) : ceux de la première arme équipée, comme pour la formule.
 * Sans arme équipée, la formule vaut les dommages à mains nues : ils sont contondants.
 *
 * @param {COActor|null|undefined} actor Acteur qui effectue l'action.
 * @param {string|null|undefined} formula Formule de dommages configurée.
 * @returns {{ damageType: string, qualities: string[] }} Type vide et aucune qualité si la formule ne reprend pas l'arme, ou sans acteur.
 */
export function getWeaponDamageTraits(actor, formula) {
  if (!actor || !String(formula ?? "").includes(WEAPON_DAMAGE)) return { damageType: "", qualities: [] }
  const weapon = actor.equippedWeapons?.[0]
  if (!weapon) return { damageType: "bludgeoning", qualities: [] }

  const dmg = weapon.system.weaponReferenceAction?.resolvers[0]?.dmg
  return {
    damageType: dmg?.type || weapon.system.damagetype || "",
    qualities: [...new Set([...(dmg?.qualities ?? []), ...(weapon.system.damageQualities ?? [])])],
  }
}
