/**
 * Calcul du modificateur d'une manœuvre de combat (COF2 p. 217-218).
 * Fonctions pures, sans dépendance à Foundry, pour être testables en dehors du jeu.
 *
 * Les manœuvres sont apportées par un module de contenu, dans `game.system.CONST.maneuvers`.
 *
 * @typedef {object} Maneuver
 * @property {string} id Identifiant, aussi utilisé comme clé du compteur de tentatives.
 * @property {string} label Clé de traduction du nom.
 * @property {string} [img] Image de la carte de tchat.
 * @property {number} [modifier=0] Modificateur propre à la manœuvre.
 * @property {number} [quadrupedModifier] Modificateur qui le remplace contre un quadrupède.
 * @property {string} [ability] Caractéristique de l'attaquant ajoutée au test (Distraire : `cha`).
 * @property {boolean} [size=false] La différence de taille modifie-t-elle le test ?
 *
 * @typedef {object} ManeuverModifier
 * @property {"maneuver"|"quadruped"|"ability"|"finesse"|"size"|"repetition"|"free"} id
 * @property {number} value
 */

/** Modificateur par catégorie de taille d'écart */
export const SIZE_STEP = 5

/** Malus par tentative déjà faite contre la même cible */
export const REPETITION_STEP = 5

/** Seuil de critique qu'aucun d20 n'atteint : une manœuvre n'a pas de réussite critique (p. 217). `Infinity` ne survit pas au JSON d'un jet. */
export const NO_CRITICAL = 21

/**
 * Modificateur dû à la taille : le plus petit des deux est désavantagé (p. 218).
 *
 * @param {string|null|undefined} attackerSize Taille de l'attaquant.
 * @param {string|null|undefined} targetSize Taille de la cible.
 * @param {string[]} order Tailles, de la plus petite à la plus grande.
 * @returns {number} 0 si l'une des tailles est inconnue.
 */
export function getSizeModifier(attackerSize, targetSize, order) {
  const attacker = order.indexOf(attackerSize)
  const target = order.indexOf(targetSize)
  if (attacker === -1 || target === -1) return 0
  return (attacker - target) * SIZE_STEP
}

/**
 * Détail des modificateurs du test de l'attaquant. Les lignes nulles sont omises.
 *
 * @param {Maneuver} maneuver
 * @param {object} [context={}]
 * @param {Record<string, number>} [context.abilities={}] Valeurs des caractéristiques de l'attaquant.
 * @param {string} [context.attackerSize]
 * @param {string} [context.targetSize]
 * @param {string[]} [context.sizeOrder=[]] Tailles, de la plus petite à la plus grande.
 * @param {number} [context.attempts=0] Tentatives de cette manœuvre déjà faites contre la cible, tous attaquants confondus.
 * @param {boolean} [context.quadruped=false] La cible est-elle un quadrupède ?
 * @param {boolean} [context.finesse=false] L'AGI remplace-t-elle la FOR dans l'attaque au contact ?
 * @param {number} [context.freeModifier=0] Modificateur libre.
 * @returns {{ modifiers: ManeuverModifier[], total: number }}
 */
export function computeManeuverModifiers(
  maneuver,
  { abilities = {}, attackerSize, targetSize, sizeOrder = [], attempts = 0, quadruped = false, finesse = false, freeModifier = 0 } = {},
) {
  const againstQuadruped = quadruped && maneuver.quadrupedModifier !== undefined
  const modifiers = [
    againstQuadruped ? { id: "quadruped", value: maneuver.quadrupedModifier } : { id: "maneuver", value: maneuver.modifier ?? 0 },
    { id: "ability", value: maneuver.ability ? (abilities[maneuver.ability] ?? 0) : 0 },
    { id: "finesse", value: finesse ? (abilities.agi ?? 0) - (abilities.for ?? 0) : 0 },
    { id: "size", value: maneuver.size ? getSizeModifier(attackerSize, targetSize, sizeOrder) : 0 },
    { id: "repetition", value: -attempts * REPETITION_STEP },
    { id: "free", value: Number(freeModifier) || 0 },
  ].filter(({ value }) => value !== 0)
  return { modifiers, total: modifiers.reduce((sum, { value }) => sum + value, 0) }
}
