/**
 * Moteur de règles pur (sans dépendance Foundry) pour les types de dégâts,
 * la règle du critique COF2 (p. 213), les RD globales/conditionnelles et
 * les résistances/immunités/vulnérabilités (p. 218–219 & Bestiaire).
 */

export const DEFAULT_DAMAGE_ALIASES = Object.freeze({
  impact: "bludgeoning",
  ice: "cold",
  putrid: "disease",
})

export const DEFAULT_DAMAGE_GROUPS = Object.freeze({
  physical: ["slashing", "piercing", "bludgeoning"],
  elemental: ["fire", "cold", "acid", "lightning"],
  special: ["poison", "disease", "sacred", "necrotic", "mental", "sonic", "falling"],
})

/** Cible « Tous les DM » d'une résistance, d'une immunité ou d'une vulnérabilité : elle vaut aussi pour des DM sans type */
export const ALL_DAMAGE_TARGET = "allDamage"

/** Qualités portées d'office par un type ou une autre qualité : des DM sacrés contournent « sauf Béni / Sacré », un sort est toujours magique (l'inverse est faux : une arme magique n'est pas un sort) */
export const DEFAULT_IMPLIED_QUALITIES = Object.freeze({ sacred: ["blessed"], spell: ["magic"] })

/**
 * Arrondit les totaux de plusieurs composantes sans changer le total de l'attaque : seule la somme est arrondie au supérieur, l'écart est réparti sur les plus grandes parties décimales.
 * Une attaque assurée divise ainsi l'ensemble des DM par 2 une seule fois (COF2 p. 216).
 *
 * @param {number[]} totals Totaux des composantes, éventuellement décimaux.
 * @returns {number[]} Totaux entiers, dont la somme vaut l'arrondi supérieur de la somme d'origine.
 */
export function roundPartTotals(totals) {
  const rounded = totals.map((total) => Math.floor(total))
  const target = Math.ceil(totals.reduce((sum, total) => sum + total, 0))
  const missing = target - rounded.reduce((sum, total) => sum + total, 0)
  const byRemainder = totals.map((total, index) => ({ index, remainder: total - rounded[index] })).sort((a, b) => b.remainder - a.remainder)
  for (const { index } of byRemainder.slice(0, missing)) rounded[index] += 1
  return rounded
}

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
  const sourceList =
    Array.isArray(parts) && parts.length > 0
      ? parts
      : [{ formula: fallbackFormula, total: fallbackTotal, damageType: fallbackType, qualities: fallbackQualities, isBonusDice: false }]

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
 * Étend les cibles de groupes (`allPhysical`, `allElemental`) en leurs types individuels. `allDamage` est conservée telle quelle.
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
  drBypassesByGroup = {},
  stackTypedDr = true,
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
  if (modifiers.hasDiseaseImmunityState) mergedImmunities.add("disease")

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
    drBypassesByGroup: normalizeByGroup(drBypassesByGroup),
    stackTypedDr: stackTypedDr !== false,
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
 * Immunité (×0) → Critique → Multiplicateur manuel → RD (globale + par type appliquées une seule fois par attaque) → Résistance ÷2 / Vulnérabilité ×2 → plancher global à 1 DM (sauf immunité totale).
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
 * @param {boolean} [params.minDamageAfterDr=true] Conserver au moins 1 DM après la RD (COF2 : true, COC2/CTH : false).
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
  minDamageAfterDr = true,
} = {}) {
  const normalized = normalizeDamageParts({ parts })
  if (manualMultiplier === 0 || normalized.length === 0) {
    return { finalDamage: 0, breakdown: [], badges: [] }
  }

  // Soin : ni RD, ni affinités, ni critique
  if (manualMultiplier < 0) {
    const rawSum = normalized.reduce((sum, part) => sum + part.total, 0)
    return { finalDamage: Math.ceil(Math.abs(rawSum * manualMultiplier)), breakdown: [], badges: [] }
  }

  const critParts = applyCriticalToParts({
    parts: normalized,
    isCritical,
    actionType,
    isOpposedOrAuto,
    spellCritTotal,
    cof2Critical,
  })

  const immunities = new Set(defenses.immunities ?? [])
  const resistances = new Set(defenses.resistances ?? [])
  const vulnerabilities = new Set(defenses.vulnerabilities ?? [])
  const drBypasses = new Set(defenses.drBypasses ?? [])
  const drBypassesByGroup = defenses.drBypassesByGroup ?? {}
  const stackTypedDr = defenses.stackTypedDr !== false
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
  const hasGroupBypass = (traits, targetTrait, globalSet, byGroupObj) => {
    const groupId = targetTrait && targetTrait !== ALL_DAMAGE_TARGET ? (typeToGroup[targetTrait] ?? "qualities") : null
    const groupList = groupId && Array.isArray(byGroupObj?.[groupId]) ? byGroupObj[groupId] : []
    return traits.some((t) => t !== targetTrait && (globalSet.has(t) || groupList.includes(t)))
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

  // Les composantes de même type et de mêmes qualités effectives (arme + dés bonus) sont réunies :
  // elles subissent ensemble RD, résistance et arrondi. L'ordre d'origine est conservé dans breakdown.
  const groups = new Map()
  for (const [index, part] of critParts.entries()) {
    const impliedQualities = [part.damageType, ...(part.qualities ?? [])].flatMap((trait) => DEFAULT_IMPLIED_QUALITIES[trait] ?? [])
    const effectiveQualities = [...new Set([...(part.qualities ?? []), ...impliedQualities])].sort()
    const key = [part.damageType, ...effectiveQualities].join("|")
    const group = groups.get(key)
    if (group) {
      group.effectiveTotal += part.effectiveTotal
      group.members.push({ part, index })
    } else {
      groups.set(key, { ...part, key, effectiveQualities, members: [{ part, index }] })
    }
  }

  // Détail par composante : la part finale d'un groupe est répartie au prorata à sa position d'origine
  const setBreakdown = (group, details) => {
    for (const [mIdx, { part: member, index }] of group.members.entries()) {
      const share = group.effectiveTotal > 0 ? member.effectiveTotal / group.effectiveTotal : mIdx === 0 ? 1 : 0
      breakdown[index] = {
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
      }
    }
  }

  const compareKeys = (a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)
  const hasRealFormula = (part) => Boolean(part.formula && String(part.formula).trim() !== "0")
  const buildActiveGroup = (group, baseAmount) => {
    const traits = [group.damageType, ...group.effectiveQualities].filter(Boolean)
    const isGlobalBypassed = globalDr > 0 && traits.some((t) => drBypasses.has(t))
    const rawTypedDr = group.damageType ? Number(drByType[group.damageType]) || 0 : 0
    const isTypedBypassed = rawTypedDr > 0 && hasGroupBypass(traits, group.damageType, new Set(), drBypassesByGroup)
    const matchingResistances = [...traits, ALL_DAMAGE_TARGET].filter((t) => resistances.has(t))
    const activeResistance = matchingResistances.find((res) => !hasGroupBypass(traits, res, resistanceBypasses, resistanceBypassesByGroup)) ?? null
    const isResistant = Boolean(activeResistance)
    const matchedVulnerability = [...traits, ALL_DAMAGE_TARGET].find((t) => vulnerabilities.has(t)) ?? null
    const isVulnerable = Boolean(matchedVulnerability)
    const multiplier = isVulnerable && !isResistant ? 2 : isResistant && !isVulnerable ? 0.5 : 1

    if (applyDr && isGlobalBypassed) addBadge({ kind: "drBypassed" })
    if (applyDr && isTypedBypassed) addBadge({ kind: "drBypassed", type: group.damageType })
    if (!activeResistance) {
      for (const bypassedRes of matchingResistances) {
        addBadge({ kind: "resistanceBypassed", type: bypassedRes })
      }
    }

    return {
      ...group,
      baseAmount,
      drApplied: 0,
      isGlobalBypassed,
      isTypedBypassed,
      isResistant,
      activeResistance,
      isVulnerable,
      matchedVulnerability,
      multiplier,
    }
  }

  const activeGroups = []
  let fallbackRolledGroup = null

  // Passe 1 : immunités, multiplicateur manuel et pré-calcul des modificateurs par groupe
  for (const group of groups.values()) {
    const traits = [group.damageType, ...group.effectiveQualities].filter(Boolean)

    // 1. Immunité → 0 DM (aucun plancher à 1), sauf contournement explicite (sur type ou qualité)
    const matchingImmunities = [...traits, ALL_DAMAGE_TARGET].filter((t) => immunities.has(t))
    const activeImmunity = matchingImmunities.find((imm) => !hasGroupBypass(traits, imm, immunityBypasses, immunityBypassesByGroup)) ?? null
    if (activeImmunity) {
      addBadge({ kind: "immune", type: activeImmunity })
      setBreakdown(group, { raw: group.effectiveTotal, drApplied: 0, final: 0, immune: true })
      continue
    }
    for (const bypassedImm of matchingImmunities) {
      addBadge({ kind: "immunityBypassed", type: bypassedImm })
    }

    // 2. Multiplicateur manuel (ex. sauvegarde réussie à ×0.5)
    const baseAmount = Math.ceil(Math.max(0, group.effectiveTotal * manualMultiplier))
    if (baseAmount <= 0) {
      if (!fallbackRolledGroup && group.members.some(({ part }) => hasRealFormula(part))) {
        fallbackRolledGroup = group
      }
      setBreakdown(group, { raw: 0, drApplied: 0, final: 0 })
      continue
    }
    hasDamage = true
    activeGroups.push(buildActiveGroup(group, baseAmount))
  }

  // Plancher avant RD (COF2 p. 219, COC2 p. 114) : une attaque avec formule de DM réduite à ≤ 0 par un malus inflige au moins 1 DM
  if (!hasDamage && fallbackRolledGroup) {
    hasDamage = true
    activeGroups.push(buildActiveGroup(fallbackRolledGroup, 1))
  }

  // Passe 2 : allocation déterministe et commutative de la RD (COF2 p. 219)
  if (applyDr) {
    // 2a. RD par type : les groupes qui contournent la RD globale consomment d'abord, puis multiplicateur décroissant
    const typedOrder = [...activeGroups].sort((a, b) => Number(b.isGlobalBypassed) - Number(a.isGlobalBypassed) || b.multiplier - a.multiplier || compareKeys(a, b))
    for (const group of typedOrder) {
      if (group.isTypedBypassed) continue
      const typedDr = group.damageType ? Number(drByType[group.damageType]) || 0 : 0
      if (typedDr <= 0) continue
      // En mode non cumulatif (ex. Vampire COF2 p. 299, Fantôme Bestiaire p. 99), la RD par type
      // n'ajoute que son éventuel excédent au-delà de la RD globale lorsque celle-ci s'applique aussi.
      const cap = stackTypedDr || group.isGlobalBypassed ? typedDr : Math.max(0, typedDr - globalDr)
      if (cap <= 0) continue
      const left = Math.min(typedDrLeft[group.damageType] ?? typedDr, cap)
      const used = Math.min(left, group.baseAmount - group.drApplied)
      typedDrLeft[group.damageType] = (typedDrLeft[group.damageType] ?? typedDr) - used
      group.drApplied += used
      if (used > 0) addBadge({ kind: "drTyped", type: group.damageType, value: typedDr })
    }

    // 2b. RD globale : multiplicateur décroissant (vulnérable ×2 → normal ×1 → résistant ÷2)
    if (globalDrLeft > 0) {
      const globalOrder = activeGroups.filter((group) => !group.isGlobalBypassed).sort((a, b) => b.multiplier - a.multiplier || compareKeys(a, b))
      for (const group of globalOrder) {
        const used = Math.min(globalDrLeft, group.baseAmount - group.drApplied)
        globalDrLeft -= used
        group.drApplied += used
        if (used > 0) addBadge({ kind: "dr", value: globalDr })
      }
    }
  }

  // Passe 3 : résistance (÷2) / vulnérabilité (×2) après la RD, et écriture du breakdown
  for (const group of activeGroups) {
    const afterDr = group.baseAmount - group.drApplied
    let finalPart = afterDr
    if (group.isResistant && !group.isVulnerable) {
      finalPart = Math.ceil(afterDr / 2)
      addBadge({ kind: "resistant", type: group.activeResistance ?? group.damageType })
    } else if (group.isVulnerable && !group.isResistant) {
      finalPart = afterDr * 2
      addBadge({ kind: "vulnerable", type: group.matchedVulnerability })
    }

    totalFinal += finalPart
    setBreakdown(group, {
      raw: group.baseAmount,
      drApplied: group.drApplied,
      final: finalPart,
      resistant: group.isResistant && !group.isVulnerable,
      vulnerable: group.isVulnerable && !group.isResistant,
    })
  }

  // Dommages minimaux post-RD : en COF2 une attaque qui touche inflige au moins 1 DM ; en COC2/CTH la RD peut tout absorber
  if (minDamageAfterDr && hasDamage && totalFinal < 1) totalFinal = 1

  return {
    finalDamage: totalFinal,
    breakdown,
    badges,
  }
}

/**
 * Indique si la RD de la cible change le résultat d'une attaque : faux si elle est contournée, si elle porte sur un autre type de dommages ou si la cible n'en a pas.
 *
 * @param {object} params Mêmes paramètres que `computeEffectiveDamage` (`applyDr` est ignoré).
 * @returns {boolean}
 */
export function isDrRelevant(params) {
  return computeEffectiveDamage({ ...params, applyDr: true }).finalDamage !== computeEffectiveDamage({ ...params, applyDr: false }).finalDamage
}
