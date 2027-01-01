/** Champ de l'acteur que modifie le bonus de DEF d'un état */
const DEFENSE_KEY = "system.combat.def.bonuses.effects"

/**
 * Bonus d'une posture défensive active aux tests opposés faits pour résister à une attaque ou à un effet.
 * Il est égal à son bonus de DEF (COF2 p. 216 : +3 en défense partielle, +5 en défense totale) : il est donc lu dans l'état de la posture.
 * Fonction pure, sans dépendance à Foundry, pour être testable en dehors du jeu.
 *
 * @param {{ id: string }[]} stances Postures déclarées par un module de contenu (`game.system.CONST.defenseStances`).
 * @param {{ id: string, changes?: { key: string, value: number|string }[] }[]} statusEffects États déclarés (`CONFIG.statusEffects`).
 * @param {(id: string) => boolean} isActive La posture est-elle active ?
 * @returns {number} 0 sans posture active.
 */
export function getStanceOpposedBonus(stances, statusEffects, isActive) {
  const active = stances.find(({ id }) => isActive(id))
  const changes = statusEffects.find(({ id }) => id === active?.id)?.changes ?? []
  return changes.filter(({ key }) => key === DEFENSE_KEY).reduce((total, { value }) => total + (Number(value) || 0), 0)
}
