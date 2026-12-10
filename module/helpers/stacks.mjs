/**
 * Empilement des équipements : une pile a une quantité actuelle et, parfois, une quantité maximale (20 flèches par carquois).
 * Un maximum vide ou à 0 signifie que la pile n'est pas limitée.
 *
 * Fonctions pures, sans dépendance à Foundry, pour être testables en dehors du jeu.
 */

/**
 * Indique si une pile peut encore recevoir au moins une unité.
 * @param {{current: number, max: number|null}} quantity Quantité de la pile
 * @returns {boolean}
 */
export function hasStackRoom({ current, max }) {
  return !max || current < max
}

/**
 * Répartit des unités ajoutées à une pile : ce qu'elle accepte, et le surplus à ranger ailleurs.
 * @param {{current: number, max: number|null}} quantity Quantité de la pile
 * @param {number} added Nombre d'unités ajoutées
 * @returns {{total: number, surplus: number}} Nouvelle quantité de la pile, et unités qui n'y tiennent pas
 */
export function fillStack({ current, max }, added) {
  const accepted = max ? Math.min(added, Math.max(0, max - current)) : added
  return { total: current + accepted, surplus: added - accepted }
}
