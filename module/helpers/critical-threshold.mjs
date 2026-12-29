import { SYSTEM } from "../config/system.mjs"

/**
 * Seuil de critique d'une attaque : celui de l'acteur si rien n'est configuré, sinon celui de l'attaque réduit du bonus de l'acteur, sans descendre sous 16.
 *
 * @param {string|number|undefined} configured Seuil configuré sur l'attaque.
 * @param {number} [actorCritical=SYSTEM.BASE_CRITICAL] Seuil de l'acteur, modificateurs compris.
 * @returns {number}
 */
export function resolveCriticalThreshold(configured, actorCritical = SYSTEM.BASE_CRITICAL) {
  if (configured === undefined || configured === "") return actorCritical
  return Math.max(16, parseInt(configured) - (SYSTEM.BASE_CRITICAL - actorCritical))
}
