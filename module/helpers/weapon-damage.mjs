/**
 * Variables `@arme.dmg` et `@arme.skill` d'une capacité : armes équipées possibles, et remplacement par les valeurs de l'arme choisie.
 *
 * Fonctions pures, sans dépendance à Foundry, pour être testables en dehors du jeu.
 */

const DAMAGE = "@arme.dmg"
const SKILL = "@arme.skill"

/** Types d'action pour lesquels il faut une arme du même type */
const ATTACK_TYPES = ["melee", "ranged"]

/**
 * @typedef {object} WeaponChoice
 * @property {string} name Nom de l'arme, vide à mains nues.
 * @property {string} damage Formule des dommages.
 * @property {string} skill Formule d'attaque.
 * @property {string} damageType Type des dommages, éventuellement vide.
 * @property {string[]} qualities Qualités des dommages.
 */

/** Sans arme équipée : dommages et attaque à mains nues */
const UNARMED = Object.freeze({ name: "", damage: "1d3", skill: "@atc", damageType: "bludgeoning", qualities: [] })

/**
 * Une formule reprend-elle une valeur de l'arme ?
 * @param {string|null|undefined} formula
 * @returns {boolean}
 */
export function usesWeapon(formula) {
  const text = String(formula ?? "")
  return text.includes(DAMAGE) || text.includes(SKILL)
}

/**
 * Armes équipées utilisables par une action. Une action à distance demande une arme à distance ; une action de contact, une arme de contact ou les mains nues.
 * Les armes qui donneraient le même jet ne comptent qu'une fois.
 *
 * @param {COActor|null|undefined} actor Acteur qui effectue l'action.
 * @param {string} [actionType=""] Type de l'action.
 * @returns {WeaponChoice[]} Liste vide si l'action est impossible faute d'arme à distance, ou sans acteur.
 */
export function getWeaponChoices(actor, actionType = "") {
  if (!actor) return []
  const weapons = (actor.equippedWeapons ?? []).map((weapon) => ({ weapon, action: weapon.system.weaponReferenceAction })).filter(({ action }) => action?.resolvers.length > 0)
  // Les mains nues ne remplacent pas une arme à distance
  const fallback = actionType === "ranged" ? [] : [UNARMED]
  if (weapons.length === 0) return fallback

  let candidates = weapons
  if (ATTACK_TYPES.includes(actionType)) {
    // Une lance a une attaque de contact et une attaque à distance : l'action de référence passe en premier si elle convient
    candidates = weapons
      .map(({ weapon, action }) => ({ weapon, action: [action, ...weapon.system.actions].find((a) => a.type === actionType && a.resolvers.length > 0) }))
      .filter(({ action }) => action)
    if (candidates.length === 0) return fallback
  }

  const choices = new Map()
  for (const { weapon, action } of candidates) {
    const { dmg, skill } = action.resolvers[0]
    const traits = {
      damage: dmg?.formula || "0",
      skill: skill?.formula || UNARMED.skill,
      damageType: dmg?.type || weapon.system.damagetype || "",
      qualities: [...new Set([...(dmg?.qualities ?? []), ...(weapon.system.damageQualities ?? [])])].sort(),
    }
    const key = JSON.stringify(traits)
    if (!choices.has(key)) choices.set(key, { name: weapon.name, ...traits })
  }
  return [...choices.values()]
}

/**
 * Ce que toutes les armes possibles ont en commun : une valeur qui dépend de l'arme choisie vaut `null`.
 *
 * @param {WeaponChoice[]} choices Armes possibles.
 * @returns {{ damage: string|null, skill: string|null, damageType: string|null, qualities: string[]|null }}
 */
export function getCommonWeaponTraits(choices) {
  const common = (key) => {
    const [first, ...others] = choices.map((choice) => choice[key])
    return first !== undefined && others.every((value) => String(value) === String(first)) ? first : null
  }
  return { damage: common("damage"), skill: common("skill"), damageType: common("damageType"), qualities: common("qualities") }
}

/**
 * Remplace les variables de l'arme dans une formule.
 *
 * @param {string} formula Formule configurée.
 * @param {{ damage: string|null, skill: string|null }} weapon Arme choisie, ou valeurs communes aux armes possibles.
 * @returns {string|null} `null` si la formule reprend une valeur qui dépend de l'arme.
 */
export function replaceWeaponFormula(formula, { damage, skill }) {
  if (!usesWeapon(formula)) return formula
  if ((formula.includes(DAMAGE) && damage === null) || (formula.includes(SKILL) && skill === null)) return null
  return formula.replaceAll(DAMAGE, damage).replaceAll(SKILL, skill)
}

/**
 * Applique l'arme choisie aux données d'une résolution : formules, puis type et qualités des composantes qui reprennent ses dommages.
 * Un type déjà configuré est gardé.
 *
 * @param {object} data Données de la résolution (`Resolver.toObject()`), modifiées sur place.
 * @param {WeaponChoice} weapon Arme choisie.
 * @param {string} [itemType=""] Type des dommages de l'objet qui porte l'action.
 * @returns {object} Les données modifiées.
 */
export function applyWeaponToResolver(data, weapon, itemType = "") {
  const replace = (target, key) => {
    if (usesWeapon(target?.[key])) target[key] = replaceWeaponFormula(target[key], weapon)
  }
  const replaceDamage = (part, typeKey) => {
    if (String(part?.formula ?? "").includes(DAMAGE)) {
      part[typeKey] = part[typeKey] || itemType || weapon.damageType
      part.qualities = [...new Set([...(part.qualities ?? []), ...weapon.qualities])]
    }
    replace(part, "formula")
  }

  replace(data.skill, "formula")
  replace(data.skill, "difficulty")
  replaceDamage(data.dmg, "type")
  for (const part of data.damageParts ?? []) replaceDamage(part, "damageType")

  const effect = data.additionalEffect
  // Un effet ne porte pas de qualités
  if (String(effect?.formula ?? "").includes(DAMAGE)) effect.elementType = effect.elementType || weapon.damageType
  replace(effect, "formula")
  return data
}
