import { cleanFormulaSigns } from "./formula-signs.mjs"

/**
 * Résultat d'un test opposé, du point de vue de l'attaquant (celui qui a lancé le test) :
 * - une réussite critique d'un seul des deux l'emporte, quel que soit le total de l'autre (COF2 p. 201) ;
 * - un 1 d'un seul des deux échoue automatiquement (COF2 p. 201) ;
 * - sinon le plus haut total l'emporte, y compris entre deux critiques (COC2 p. 60) ;
 * - à égalité, personne ne l'emporte : statu quo, ou relance pour un test d'attaque (COF2 p. 201, 202 et 213).
 *
 * @param {object} params
 * @param {{total: number, isCritical: boolean, isFumble: boolean}} params.attacker Jet de l'attaquant
 * @param {{total: number, isCritical: boolean, isFumble: boolean}} params.defender Jet du défenseur
 * @returns {{isSuccess: boolean, isFailure: boolean, isTie: boolean, isCritical: boolean, isFumble: boolean}}
 *   `isCritical` (ou `isFumble`) n'est vrai que si l'attaquant l'emporte (ou échoue) : un critique battu par un meilleur
 *   critique n'en a pas les effets
 */
export function computeOpposedOutcome({ attacker, defender }) {
  let difference
  if (Boolean(attacker.isCritical) !== Boolean(defender.isCritical)) difference = attacker.isCritical ? 1 : -1
  else if (Boolean(attacker.isFumble) !== Boolean(defender.isFumble)) difference = attacker.isFumble ? -1 : 1
  else difference = attacker.total - defender.total

  const isSuccess = difference > 0
  const isFailure = difference < 0
  return {
    isSuccess,
    isFailure,
    isTie: difference === 0,
    isCritical: Boolean(attacker.isCritical) && isSuccess,
    isFumble: Boolean(attacker.isFumble) && isFailure,
  }
}

/**
 * Recalcule le résultat d'une cible dont le test opposé est résolu, après un point de chance de l'un des deux
 * @param {object} targetResult Résultat de la cible : `difficulty` est le total du défenseur
 * @param {{total: number, isCritical: boolean, isFumble: boolean}} attacker Jet de l'attaquant
 * @returns {object} Le résultat de la cible mis à jour
 */
export function recomputeOpposedTarget(targetResult, attacker) {
  const defender = { total: Number(targetResult.difficulty), isCritical: targetResult.opposeIsCritical, isFumble: targetResult.opposeIsFumble }
  return { ...targetResult, ...computeOpposedOutcome({ attacker, defender }) }
}

/**
 * Dés du d20 d'un jet, gardés ou écartés (dé bonus ou malus), pour l'infobulle des cartes de tchat.
 *
 * @param {Roll} roll
 * @returns {{ result: number, active: boolean }[]}
 */
export function getRolledDices(roll) {
  return (roll.dice[0]?.results ?? []).map(({ result, active }) => ({ result, active: active !== false }))
}

/**
 * Formule du jet de la cible. Les valeurs nulles sont omises.
 *
 * @param {string} dice
 * @param {(number|undefined)[]} values Score, bonus de posture, bonus ou malus saisi.
 * @returns {string}
 */
export function buildOpposedFormula(dice, values) {
  return cleanFormulaSigns([dice, ...values.filter(Boolean)].join(" + "))
}
