/**
 * Taxonomie des types, groupes, qualités et contournements de dommages.
 *
 * Ces registres sont volontairement non figés afin qu'un module d'univers
 * (cof2-base, coc2-base, cth-base…) puisse les compléter au hook `init` via
 * `game.system.CONST.DAMAGE_*`.
 */

export const DAMAGE_GROUPS = {
  physical: {
    id: "physical",
    label: "CO.damage.group.physical",
    types: ["slashing", "piercing", "bludgeoning"],
  },
  elemental: {
    id: "elemental",
    label: "CO.damage.group.elemental",
    types: ["fire", "cold", "acid", "lightning"],
  },
  special: {
    id: "special",
    label: "CO.damage.group.special",
    types: ["poison", "disease", "sacred", "necrotic", "mental", "sonic", "falling"],
    noMaster: true,
  },
}

/** Cible « Tous les DM » des modificateurs de résistance, d'immunité et de vulnérabilité (DM sans type compris) */
export const DAMAGE_ALL_TARGET = {
  id: "allDamage",
  label: "CO.damage.group.allDamage",
  icon: "fa-solid fa-burst",
}

export const DAMAGE_TYPES = {
  slashing: {
    id: "slashing",
    label: "CO.damage.slashing",
    group: "CO.damage.groupLabel.physical",
    icon: "fa-solid fa-sword",
  },
  piercing: {
    id: "piercing",
    label: "CO.damage.piercing",
    group: "CO.damage.groupLabel.physical",
    icon: "fa-solid fa-bow-arrow",
  },
  bludgeoning: {
    id: "bludgeoning",
    label: "CO.damage.bludgeoning",
    group: "CO.damage.groupLabel.physical",
    icon: "fa-solid fa-hammer",
  },
  fire: {
    id: "fire",
    label: "CO.damage.fire",
    group: "CO.damage.groupLabel.elemental",
    icon: "fa-solid fa-fire",
  },
  cold: {
    id: "cold",
    label: "CO.damage.cold",
    group: "CO.damage.groupLabel.elemental",
    icon: "fa-solid fa-snowflake",
  },
  acid: {
    id: "acid",
    label: "CO.damage.acid",
    group: "CO.damage.groupLabel.elemental",
    icon: "fa-solid fa-flask",
  },
  lightning: {
    id: "lightning",
    label: "CO.damage.lightning",
    group: "CO.damage.groupLabel.elemental",
    icon: "fa-solid fa-bolt",
  },
  poison: {
    id: "poison",
    label: "CO.damage.poison",
    group: "CO.damage.groupLabel.special",
    icon: "fa-solid fa-skull-crossbones",
  },
  disease: {
    id: "disease",
    label: "CO.damage.disease",
    group: "CO.damage.groupLabel.special",
    icon: "fa-solid fa-biohazard",
  },
  sacred: {
    id: "sacred",
    label: "CO.damage.sacred",
    group: "CO.damage.groupLabel.special",
    icon: "fa-solid fa-sun",
  },
  necrotic: {
    id: "necrotic",
    label: "CO.damage.necrotic",
    group: "CO.damage.groupLabel.special",
    icon: "fa-solid fa-skull",
  },
  mental: {
    id: "mental",
    label: "CO.damage.mental",
    group: "CO.damage.groupLabel.special",
    icon: "fa-solid fa-brain",
  },
  sonic: {
    id: "sonic",
    label: "CO.damage.sonic",
    group: "CO.damage.groupLabel.special",
    icon: "fa-solid fa-wave-square",
  },
  falling: {
    id: "falling",
    label: "CO.damage.falling",
    group: "CO.damage.groupLabel.special",
    icon: "fa-solid fa-person-falling",
  },
}

export const DAMAGE_QUALITIES = {
  magic: {
    id: "magic",
    label: "CO.damage.quality.magic",
    group: "CO.damage.group.qualities",
    icon: "fa-solid fa-wand-magic-sparkles",
  },
  spell: {
    id: "spell",
    label: "CO.damage.quality.spell",
    group: "CO.damage.group.qualities",
    icon: "fa-solid fa-book-sparkles",
  },
  silver: {
    id: "silver",
    label: "CO.damage.quality.silver",
    group: "CO.damage.group.qualities",
    icon: "fa-solid fa-moon",
  },
  coldIron: {
    id: "coldIron",
    label: "CO.damage.quality.coldIron",
    group: "CO.damage.group.qualities",
    icon: "fa-solid fa-horseshoe",
  },
  blessed: {
    id: "blessed",
    label: "CO.damage.quality.blessed",
    group: "CO.damage.group.qualities",
    icon: "fa-solid fa-hands-praying",
  },
  unholy: {
    id: "unholy",
    label: "CO.damage.quality.unholy",
    group: "CO.damage.group.qualities",
    icon: "fa-solid fa-face-angry-horns",
  },
}

export const DAMAGE_BYPASSES = {
  magic: {
    id: "magic",
    label: "CO.damage.bypass.magic",
    kind: "quality",
  },
  spell: {
    id: "spell",
    label: "CO.damage.bypass.spell",
    kind: "quality",
  },
  silver: {
    id: "silver",
    label: "CO.damage.bypass.silver",
    kind: "quality",
  },
  coldIron: {
    id: "coldIron",
    label: "CO.damage.bypass.coldIron",
    kind: "quality",
  },
  blessed: {
    id: "blessed",
    label: "CO.damage.bypass.blessed",
    kind: "quality",
  },
  unholy: {
    id: "unholy",
    label: "CO.damage.bypass.unholy",
    kind: "quality",
  },
  slashing: {
    id: "slashing",
    label: "CO.damage.bypass.slashing",
    kind: "type",
  },
  piercing: {
    id: "piercing",
    label: "CO.damage.bypass.piercing",
    kind: "type",
  },
  bludgeoning: {
    id: "bludgeoning",
    label: "CO.damage.bypass.bludgeoning",
    kind: "type",
  },
  fire: {
    id: "fire",
    label: "CO.damage.bypass.fire",
    kind: "type",
  },
  acid: {
    id: "acid",
    label: "CO.damage.bypass.acid",
    kind: "type",
  },
  mental: {
    id: "mental",
    label: "CO.damage.bypass.mental",
    kind: "type",
  },
}

/**
 * Alias rétrocompatibles pour les valeurs historiques présentes dans les compendiums
 * (`impact` → `bludgeoning`, `ice` → `cold`, `putrid` → `disease`).
 */
export const DAMAGE_TYPE_ALIASES = {
  impact: "bludgeoning",
  ice: "cold",
  putrid: "disease",
}

/** Familles de types de dommages proposées comme cibles d'un modificateur. */
export const DAMAGE_GROUP_TARGETS = {
  allPhysical: { id: "allPhysical", label: "CO.damage.group.allPhysical" },
  allElemental: { id: "allElemental", label: "CO.damage.group.allElemental" },
}

/**
 * Clé de traduction d'une cible de défense aux dommages : tous les DM, famille, type (ancien nom compris) ou propriété.
 * @param {string} target
 * @returns {string|undefined} undefined si la cible est inconnue
 */
export function getDamageTargetLabel(target) {
  if (target === DAMAGE_ALL_TARGET.id) return DAMAGE_ALL_TARGET.label
  return (DAMAGE_GROUP_TARGETS[target] ?? DAMAGE_TYPES[DAMAGE_TYPE_ALIASES[target] ?? target] ?? DAMAGE_QUALITIES[target])?.label
}
