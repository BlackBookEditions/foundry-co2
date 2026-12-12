/**
 * Moteur de règles pur (sans dépendance Foundry) pour les types de dégâts,
 * la règle du critique COF2 (p. 213), les RD globales/conditionnelles et
 * les résistances/immunités/vulnérabilités (p. 218–219 & Bestiaire).
 */

export const DEFAULT_DAMAGE_ALIASES = Object.freeze({
  impact: "bludgeoning",
  ice: "cold",
})

export const DEFAULT_DAMAGE_GROUPS = Object.freeze({
  physical: ["slashing", "piercing", "bludgeoning"],
  elemental: ["fire", "cold", "acid", "lightning"],
  special: ["poison", "sacred", "necrotic", "mental", "sonic", "falling"],
})

/** Qualités portées d'office par un type : des DM sacrés contournent « sauf Béni / Sacré » */
const IMPLIED_QUALITIES = Object.freeze({ sacred: ["blessed"] })

/**
 * Normalise un type de dégâts brut (y compris les valeurs historiques `impact`, `ice`, `magic`).
 *
 * @param {string|null|undefined} rawType Identifiant brut du type de dégâts.
 * @param {Record<string, string>} [aliases=DEFAULT_DAMAGE_ALIASES] Table d'alias rétrocompatibles.
 * @returns {{ type: string, extraQualities: string[] }} Type canonique et qualités extraites.
 */
export function normalizeDamageType(rawType, aliases = DEFAULT_DAMAGE_ALIASES) {
  if (typeof rawType !== "string") return { type: "", extraQualities: [] }
  const trimmed = rawType.trim()
  if (!trimmed) return { type: "", extraQualities: [] }
  if (trimmed === "magic") return { type: "", extraQualities: ["magic"] }
  return {
    type: aliases[trimmed] ?? trimmed,
    extraQualities: [],
  }
}

/**
 * Normalise une liste de composantes de dégâts ou construit une composante unique à partir d'un fallback legacy.
 *
 * @param {object} [params={}]
 * @param {Array<object>} [params.parts] Composantes typées éventuelles.
 * @param {string} [params.fallbackFormula=""] Formule brute de repli.
 * @param {number} [params.fallbackTotal=0] Total brut de repli.
 * @param {string} [params.fallbackType=""] Type de dégâts de repli.
 * @param {Iterable<string>} [params.fallbackQualities=[]] Qualités de repli.
 * @param {Record<string, string>} [params.aliases=DEFAULT_DAMAGE_ALIASES] Alias de types.
 * @returns {Array<{ label: string, formula: string, total: number, damageType: string, qualities: string[], isBonusDice: boolean }>}
 */
export function normalizeDamageParts({ parts, fallbackFormula = "", fallbackTotal = 0, fallbackType = "", fallbackQualities = [], aliases = DEFAULT_DAMAGE_ALIASES } = {}) {
  const sourceList = Array.isArray(parts) && parts.length > 0 ? parts : [{ formula: fallbackFormula, total: fallbackTotal, damageType: fallbackType, qualities: fallbackQualities, isBonusDice: false }]

  return sourceList.map((part) => {
    const { type, extraQualities } = normalizeDamageType(part.damageType ?? part.type ?? "", aliases)
    const qualities = [...new Set([...(part.qualities ?? []), ...extraQualities].filter(Boolean))]
    return {
      label: part.label ?? "",
      formula: part.formula ?? "",
      total: Number(part.total) || 0,
      damageType: type,
      qualities,
      isBonusDice: Boolean(part.isBonusDice),
    }
  })
}

/**
 * Étend les cibles de groupes (`allPhysical`, `allElemental`) en leurs types individuels.
 *
 * @param {Iterable<string>} targets Liste de cibles (types ou groupes).
 * @param {Record<string, string[]>} [groups=DEFAULT_DAMAGE_GROUPS] Définition des groupes.
 * @returns {string[]} Liste dédupliquée des identifiants atomiques.
 */
export function expandGroupTargets(targets, groups = DEFAULT_DAMAGE_GROUPS) {
  const out = new Set()
  for (const target of targets ?? []) {
    if (!target) continue
    if (target === "allPhysical" && groups.physical) {
      groups.physical.forEach((t) => out.add(t))
    } else if (target === "allElemental" && groups.elemental) {
      groups.elemental.forEach((t) => out.add(t))
    } else {
      out.add(target)
    }
  }
  return [...out]
}

/**
 * Applique la règle de réussite critique COF2 (p. 213) sur les composantes de dégâts.
 *
 * - Attaque physique (`melee`, `ranged`…) : les composantes de base (`!isBonusDice`) sont doublées,
 *   les dés bonus (`isBonusDice: true`) restent inchangés.
 * - Sort contre la DEF (`spell`, `magical` hors `@oppose`/`auto`) : rien n'est doublé, mais une
 *   composante `+1d4°` (`spellCritTotal`) du même type que la composante principale est ajoutée.
 *
 * @param {object} params
 * @param {Array<object>} params.parts Composantes normalisées.
 * @param {boolean} [params.isCritical=false] La cible subit un critique.
 * @param {string} [params.actionType="melee"] Type d'action (`melee`, `ranged`, `spell`, `magical`…).
 * @param {boolean} [params.isOpposedOrAuto=false] True pour un jet opposé ou une touche automatique.
 * @param {number} [params.spellCritTotal=0] Total évalué du dé `+1d4°` pour un sort critique.
 * @param {boolean} [params.cof2Critical=false] Règle critique COF2 active (sinon aucune transformation).
 * @returns {Array<object>} Composantes avec `effectiveTotal` et `doubled`.
 */
export function applyCriticalToParts({ parts, isCritical = false, actionType = "melee", isOpposedOrAuto = false, spellCritTotal = 0, cof2Critical = false }) {
  const baseParts = parts.map((part) => ({
    ...part,
    effectiveTotal: part.total,
    doubled: false,
  }))

  if (!isCritical || !cof2Critical) return baseParts

  const isSpell = actionType === "spell" || actionType === "magical"
  if (isSpell) {
    if (isOpposedOrAuto || !(spellCritTotal > 0)) return baseParts
    const primary = baseParts[0] ?? { damageType: "", qualities: [] }
    const qualities = [...new Set([...(primary.qualities ?? []), "magic"])]
    return [
      ...baseParts,
      {
        label: "Critique (+1d4°)",
        formula: "1d4°",
        total: spellCritTotal,
        effectiveTotal: spellCritTotal,
        damageType: primary.damageType,
        qualities,
        isBonusDice: true,
        isSpellCrit: true,
        doubled: false,
      },
    ]
  }

  return baseParts.map((part) => {
    if (part.isBonusDice) return part
    return {
      ...part,
      effectiveTotal: part.total * 2,
      doubled: true,
    }
  })
}

/**
 * Fusionne les défenses de la fiche (`combat.dr` + `damageTraits`) avec celles issues des modificateurs.
 *
 * @param {object} [params={}]
 * @param {number} [params.globalDr=0] Valeur de RD globale (`system.combat.dr.value`).
 * @param {Record<string, number>} [params.drByType={}] RD par type saisies sur la fiche.
 * @param {Iterable<string>} [params.drBypasses=[]] Contournements de la RD globale.
 * @param {Iterable<string>} [params.resistances=[]] Types résistés (÷2) sur la fiche.
 * @param {Iterable<string>} [params.resistanceBypasses=[]] Contournements des résistances.
 * @param {Iterable<string>} [params.immunities=[]] Types immunisés (×0) sur la fiche.
 * @param {Iterable<string>} [params.vulnerabilities=[]] Types/qualités vulnérables (×2) sur la fiche.
 * @param {object} [params.modifiers={}] Défenses issues des modificateurs actifs.
 * @param {Array<{ target: string, value: number }>} [params.modifiers.reductions] Modificateurs `damageReduction`.
 * @param {Iterable<string>} [params.modifiers.resistances] Cibles `damageResistance`.
 * @param {Iterable<string>} [params.modifiers.immunities] Cibles `damageImmunity`.
 * @param {Iterable<string>} [params.modifiers.vulnerabilities] Cibles `damageVulnerability`.
 * @param {boolean} [params.modifiers.hasPoisonImmunityState=false] Pont depuis `state / poisonImmunity`.
 * @param {Record<string, string[]>} [params.groups=DEFAULT_DAMAGE_GROUPS] Groupes de types.
 * @returns {{ globalDr: number, drByType: Record<string, number>, drBypasses: string[], resistances: string[], resistanceBypasses: string[], immunities: string[], vulnerabilities: string[] }}
 */
export function mergeDamageDefenses({
  globalDr = 0,
  drByType = {},
  drBypasses = [],
  resistances = [],
  resistanceBypasses = [],
  resistanceBypassesByGroup = {},
  immunities = [],
  immunityBypasses = [],
  immunityBypassesByGroup = {},
  vulnerabilities = [],
  modifiers = {},
  groups = DEFAULT_DAMAGE_GROUPS,
} = {}) {
  const mergedDrByType = {}
  for (const [key, val] of Object.entries(drByType ?? {})) {
    const num = Number(val) || 0
    if (num > 0) mergedDrByType[key] = (mergedDrByType[key] ?? 0) + num
  }
  for (const mod of modifiers.reductions ?? []) {
    const num = Number(mod?.value) || 0
    if (num <= 0) continue
    for (const expanded of expandGroupTargets([mod.target], groups)) {
      mergedDrByType[expanded] = (mergedDrByType[expanded] ?? 0) + num
    }
  }

  const mergedImmunities = new Set(expandGroupTargets([...(immunities ?? []), ...(modifiers.immunities ?? [])], groups))
  if (modifiers.hasPoisonImmunityState) mergedImmunities.add("poison")

  const mergedResistances = new Set(expandGroupTargets([...(resistances ?? []), ...(modifiers.resistances ?? [])], groups))
  const mergedVulnerabilities = new Set(expandGroupTargets([...(vulnerabilities ?? []), ...(modifiers.vulnerabilities ?? [])], groups))

  const normalizeByGroup = (raw) => {
    const out = {}
    for (const [groupId, list] of Object.entries(raw ?? {})) {
      if (!Array.isArray(list)) continue
      const clean = [...new Set(list.filter(Boolean))]
      if (clean.length > 0) out[groupId] = clean
    }
    return out
  }

  return {
    globalDr: Math.max(0, Number(globalDr) || 0),
    drByType: mergedDrByType,
    drBypasses: [...new Set(drBypasses ?? [])],
    resistances: [...mergedResistances],
    resistanceBypasses: [...new Set(resistanceBypasses ?? [])],
    resistanceBypassesByGroup: normalizeByGroup(resistanceBypassesByGroup),
    immunities: [...mergedImmunities],
    immunityBypasses: [...new Set(immunityBypasses ?? [])],
    immunityBypassesByGroup: normalizeByGroup(immunityBypassesByGroup),
    vulnerabilities: [...mergedVulnerabilities],
    groups,
  }
}

/**
 * Calcule les dommages effectifs subis par une cible selon l'ordre exact de COF2 (p. 219) :
 * Immunité (×0) → Critique → Multiplicateur manuel → RD (globale + par type, min 1) → Résistance ÷2 / Vulnérabilité ×2 (min 1).
 *
 * @param {object} params
 * @param {Array<object>} params.parts Composantes de dégâts (passées à `normalizeDamageParts`).
 * @param {object} [params.defenses={}] Défenses fusionnées (`mergeDamageDefenses`).
 * @param {boolean} [params.isCritical=false] La cible subit un critique.
 * @param {string} [params.actionType="melee"] Type d'action.
 * @param {boolean} [params.isOpposedOrAuto=false] True si jet opposé ou automatique.
 * @param {number} [params.spellCritTotal=0] Total du `+1d4°` critique de sort.
 * @param {number} [params.manualMultiplier=1] Multiplicateur manuel (0, 0.5, 1, 2, ou -1 pour soin).
 * @param {boolean} [params.applyDr=true] Appliquer la RD.
 * @param {boolean} [params.cof2Critical=false] Activer la règle critique COF2.
 * @returns {{ finalDamage: number, breakdown: Array<object>, badges: Array<{ kind: string, type?: string, value?: number }> }}
 */
export function computeEffectiveDamage({
  parts,
  defenses = {},
  isCritical = false,
  actionType = "melee",
  isOpposedOrAuto = false,
  spellCritTotal = 0,
  manualMultiplier = 1,
  applyDr = true,
  cof2Critical = false,
} = {}) {
  const normalized = normalizeDamageParts({ parts })
  if (manualMultiplier === 0 || normalized.length === 0) {
    return { finalDamage: 0, breakdown: [], badges: [] }
  }

  const critParts = applyCriticalToParts({
    parts: normalized,
    isCritical,
    actionType,
    isOpposedOrAuto,
    spellCritTotal,
    cof2Critical,
  })

  if (manualMultiplier < 0) {
    const rawSum = critParts.reduce((sum, p) => sum + p.effectiveTotal, 0)
    const healAmount = Math.ceil(Math.abs(rawSum * manualMultiplier))
    return { finalDamage: healAmount, breakdown: [], badges: [] }
  }

  const immunities = new Set(defenses.immunities ?? [])
  const resistances = new Set(defenses.resistances ?? [])
  const vulnerabilities = new Set(defenses.vulnerabilities ?? [])
  const drBypasses = new Set(defenses.drBypasses ?? [])
  const resistanceBypasses = new Set(defenses.resistanceBypasses ?? [])
  const immunityBypasses = new Set(defenses.immunityBypasses ?? [])
  const resistanceBypassesByGroup = defenses.resistanceBypassesByGroup ?? {}
  const immunityBypassesByGroup = defenses.immunityBypassesByGroup ?? {}
  const drByType = defenses.drByType ?? {}
  const globalDr = Math.max(0, Number(defenses.globalDr) || 0)

  const typeToGroup = {}
  for (const [groupId, types] of Object.entries(defenses.groups ?? DEFAULT_DAMAGE_GROUPS)) {
    for (const t of types ?? []) typeToGroup[t] = groupId
  }
  const hasGroupBypass = (traits, damageType, globalSet, byGroupObj) => {
    const groupId = damageType ? typeToGroup[damageType] : null
    const groupList = groupId && Array.isArray(byGroupObj?.[groupId]) ? byGroupObj[groupId] : []
    return traits.some((t) => globalSet.has(t) || groupList.includes(t))
  }

  const breakdown = []
  const badges = []
  const badgeKeys = new Set()
  const addBadge = (badge) => {
    const key = `${badge.kind}:${badge.type ?? ""}:${badge.value ?? ""}`
    if (!badgeKeys.has(key)) {
      badgeKeys.add(key)
      badges.push(badge)
    }
  }

  // La RD se retranche une seule fois du total de l'attaque : ce qu'une composante n'a pas consommé passe à la suivante
  let globalDrLeft = applyDr ? globalDr : 0
  const typedDrLeft = {}
  let totalFinal = 0
  let hasDamage = false

  // Les composantes de même type et de mêmes qualités (arme + dés bonus) sont réunies : elles subissent ensemble RD, résistance et arrondi
  const groups = new Map()
  for (const part of critParts) {
    const key = [part.damageType, ...[...(part.qualities ?? [])].sort()].join("|")
    const group = groups.get(key)
    if (group) {
      group.effectiveTotal += part.effectiveTotal
      group.members.push(part)
    } else groups.set(key, { ...part, members: [part] })
  }

  // Détail par composante : la part finale d'un groupe est répartie au prorata
  const pushBreakdown = (group, details) => {
    for (const member of group.members) {
      const share = group.effectiveTotal > 0 ? member.effectiveTotal / group.effectiveTotal : 0
      breakdown.push({
        label: member.label,
        damageType: member.damageType,
        qualities: member.qualities,
        doubled: member.doubled,
        immune: false,
        resistant: false,
        vulnerable: false,
        ...details,
        raw: details.raw * share,
        drApplied: details.drApplied * share,
        final: details.final * share,
      })
    }
  }

  for (const part of groups.values()) {
    const traits = [part.damageType, ...(part.qualities ?? []), ...(IMPLIED_QUALITIES[part.damageType] ?? [])].filter(Boolean)

    // 1. Immunité → 0 DM (aucun plancher à 1), sauf contournement explicite
    const hasImmunity = Boolean(part.damageType && immunities.has(part.damageType))
    const isImmunityBypassed = hasImmunity && hasGroupBypass(traits, part.damageType, immunityBypasses, immunityBypassesByGroup)
    if (hasImmunity && !isImmunityBypassed) {
      addBadge({ kind: "immune", type: part.damageType })
      pushBreakdown(part, { raw: part.effectiveTotal, drApplied: 0, final: 0, immune: true })
      continue
    }
    if (isImmunityBypassed) {
      addBadge({ kind: "immunityBypassed", type: part.damageType })
    }

    // 2. Multiplicateur manuel (ex. sauvegarde réussie à ×0.5)
    const baseAmount = Math.ceil(Math.abs(part.effectiveTotal * manualMultiplier))
    if (baseAmount <= 0) {
      pushBreakdown(part, { raw: 0, drApplied: 0, final: 0 })
      continue
    }
    hasDamage = true

    // 3. RD globale + RD spécifique au type (COF2 p. 219)
    let drApplied = 0
    if (applyDr) {
      const typedDr = part.damageType ? Number(drByType[part.damageType]) || 0 : 0
      if (typedDr > 0) {
        const left = typedDrLeft[part.damageType] ?? typedDr
        const used = Math.min(left, baseAmount)
        typedDrLeft[part.damageType] = left - used
        drApplied += used
        addBadge({ kind: "drTyped", type: part.damageType, value: typedDr })
      }
      if (globalDr > 0) {
        const isGlobalBypassed = traits.some((t) => drBypasses.has(t))
        if (isGlobalBypassed) {
          addBadge({ kind: "drBypassed" })
        } else if (globalDrLeft > 0) {
          const used = Math.min(globalDrLeft, baseAmount - drApplied)
          globalDrLeft -= used
          drApplied += used
          addBadge({ kind: "dr", value: globalDr })
        }
      }
    }

    const afterDr = baseAmount - drApplied

    // 4. Résistance (÷2) / Vulnérabilité (×2) après la RD (COF2 p. 219)
    const hasResistance = Boolean(part.damageType && resistances.has(part.damageType))
    const isResistanceBypassed = hasResistance && hasGroupBypass(traits, part.damageType, resistanceBypasses, resistanceBypassesByGroup)
    const isResistant = hasResistance && !isResistanceBypassed
    const matchedVulnerability = traits.find((t) => vulnerabilities.has(t)) ?? null
    const isVulnerable = Boolean(matchedVulnerability)

    if (isResistanceBypassed) addBadge({ kind: "resistanceBypassed", type: part.damageType })

    let finalPart = afterDr
    if (isResistant && !isVulnerable) {
      finalPart = Math.ceil(afterDr / 2)
      addBadge({ kind: "resistant", type: part.damageType })
    } else if (isVulnerable && !isResistant) {
      finalPart = afterDr * 2
      addBadge({ kind: "vulnerable", type: matchedVulnerability })
    }

    totalFinal += finalPart
    pushBreakdown(part, {
      raw: baseAmount,
      drApplied,
      final: finalPart,
      resistant: isResistant && !isVulnerable,
      vulnerable: isVulnerable && !isResistant,
    })
  }

  // Dommages minimaux : une attaque qui touche inflige au moins 1 DM au total, sauf immunité complète
  if (hasDamage && totalFinal < 1) totalFinal = 1

  return {
    finalDamage: totalFinal,
    breakdown,
    badges,
  }
}
