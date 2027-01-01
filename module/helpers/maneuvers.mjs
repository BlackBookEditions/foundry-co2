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
 * @property {string} [description] Clé de traduction du résumé de l'effet.
 * @property {string} [effectLabel] Clé de traduction du nom de l'effet posé sur la cible (Distraire : « Distrait »), `label` par défaut.
 * @property {ManeuverEffect} [effect] Effet posé sur la cible en cas de réussite.
 * @property {ManeuverChoice[]} [choices] Effets au choix de l'attaquant, à la place de `effect`.
 * @property {{ ability: string, bonus: number, statuses?: string[] }} [push] Recul de la cible, en mètres : caractéristique de l'attaquant + bonus. Une cible acculée perd autant en DEF, et reçoit les états `statuses`.
 * @property {{ ability: string }} [hold] La prise peut être maintenue par un test opposé de cette caractéristique, contre une cible de NC inférieur au niveau de l'attaquant.
 * @property {{ ability: string, difficulty: number, bludgeoningDifficulty: number }} [knockout] Test d'une cible surprise et de NC inférieur au niveau de l'attaquant, sous peine d'être assommée.
 *
 * @typedef {object} ManeuverEffect
 * @property {string[]} [statuses] États posés.
 * @property {{ subtype: string, target: string, value: number }[]} [modifiers] Modificateurs posés.
 * @property {boolean} [lasting=false] L'effet dure jusqu'à ce qu'on y mette fin, au lieu d'un round.
 * @property {string} [endLabel] Clé de traduction du bouton qui y met fin, sur la carte de tchat.
 * @property {"target"|"attacker"} [endBy="target"] Qui peut y mettre fin, en plus du MJ.
 *
 * @typedef {ManeuverEffect & { id: string, label: string }} ManeuverChoice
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
 * @param {boolean} [context.finesse=false] L'AGI remplace-t-elle la caractéristique de l'attaque au contact ?
 * @param {string} [context.meleeAbility="for"] Caractéristique de l'attaque au contact, réglable sur la fiche.
 * @param {number} [context.freeModifier=0] Modificateur libre.
 * @returns {{ modifiers: ManeuverModifier[], total: number }}
 */
export function computeManeuverModifiers(
  maneuver,
  { abilities = {}, attackerSize, targetSize, sizeOrder = [], attempts = 0, quadruped = false, finesse = false, meleeAbility = "for", freeModifier = 0 } = {},
) {
  const againstQuadruped = quadruped && maneuver.quadrupedModifier !== undefined
  const modifiers = [
    againstQuadruped ? { id: "quadruped", value: maneuver.quadrupedModifier } : { id: "maneuver", value: maneuver.modifier ?? 0 },
    { id: "ability", value: maneuver.ability ? (abilities[maneuver.ability] ?? 0) : 0 },
    { id: "finesse", value: finesse ? (abilities.agi ?? 0) - (abilities[meleeAbility] ?? 0) : 0 },
    { id: "size", value: maneuver.size ? getSizeModifier(attackerSize, targetSize, sizeOrder) : 0 },
    { id: "repetition", value: -attempts * REPETITION_STEP },
    { id: "free", value: Number(freeModifier) || 0 },
  ].filter(({ value }) => value !== 0)
  return { modifiers, total: modifiers.reduce((sum, { value }) => sum + value, 0) }
}

/**
 * Recul imposé à la cible, en mètres.
 *
 * @param {Maneuver} maneuver
 * @param {Record<string, number>} abilities Valeurs des caractéristiques de l'attaquant.
 * @returns {number} 0 si la manœuvre ne repousse pas.
 */
export function getPushDistance(maneuver, abilities) {
  if (!maneuver.push) return 0
  return Math.max(0, (abilities[maneuver.push.ability] ?? 0) + maneuver.push.bonus)
}

/**
 * Effet à poser sur la cible en cas de réussite.
 *
 * @param {Maneuver} maneuver
 * @param {object} [context={}]
 * @param {string} [context.choice] Effet choisi, le premier de la liste par défaut.
 * @param {boolean} [context.cornered=false] La cible est-elle acculée ?
 * @param {Record<string, number>} [context.abilities={}] Valeurs des caractéristiques de l'attaquant.
 * @returns {ManeuverEffect|ManeuverChoice|null} `null` si rien n'est à poser.
 */
export function resolveManeuverEffect(maneuver, { choice, cornered = false, abilities = {} } = {}) {
  if (maneuver.choices?.length > 0) return maneuver.choices.find(({ id }) => id === choice) ?? maneuver.choices[0]
  if (maneuver.push) {
    const distance = getPushDistance(maneuver, abilities)
    if (!cornered || distance <= 0) return null
    const effect = { modifiers: [{ subtype: "combat", target: "def", value: -distance }] }
    return maneuver.push.statuses ? { ...effect, statuses: maneuver.push.statuses } : effect
  }
  return maneuver.effect ?? null
}

/**
 * Test que la cible doit réussir pour ne pas être assommée (p. 218).
 *
 * @param {Maneuver} maneuver
 * @param {object} context
 * @param {boolean} context.surprised La cible est-elle surprise ?
 * @param {boolean} context.weaker Le NC de la cible est-il inférieur au niveau de l'attaquant ?
 * @param {boolean} [context.bludgeoning=false] L'arme de l'attaquant inflige-t-elle des DM contondants ?
 * @returns {{ ability: string, difficulty: number }|null} `null` si la cible ne risque rien.
 */
export function getKnockoutTest(maneuver, { surprised, weaker, bludgeoning = false }) {
  if (!maneuver.knockout || !surprised || !weaker) return null
  const { ability, difficulty, bludgeoningDifficulty } = maneuver.knockout
  return { ability, difficulty: bludgeoning ? bludgeoningDifficulty : difficulty }
}
