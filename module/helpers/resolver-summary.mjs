import { SYSTEM } from "../config/system.mjs"
import { formatDamageParts } from "./damage-parts-display.mjs"

const PREFIX = "CO.resolver.summary"
const ABILITIES = ["agi", "con", "for", "per", "cha", "int", "vol"]
const STATS = ["atc", "atd", "atm", "def", "ini", "niv", "nc", "malusArmure"]

/** Variables d'une formule : rang (éventuellement collé à un dé : « @rangd4 »), formes à crochets, puis « @nom » ou « @préfixe.nom » */
const VARIABLE = /@(?:rang|rank)(?:\[[^\]]*\])?|@(?:toutrang|allrank|nivmod)\[[^\]]*\]|@[a-zA-Z]+(?:\.[a-zA-Z]+)*/g

const localize = (key) => game.i18n.localize(`${PREFIX}.${key}`)
const format = (key, data) => game.i18n.format(`${PREFIX}.${key}`, data)
const isEmptyFormula = (formula) => ["", "0"].includes(String(formula ?? "").trim())
const compact = (text) => String(text).replace(/\s+/g, "")
const signed = (value) => (/^[+-]/.test(value) ? value : `+${value}`)

/**
 * Nom d'une caractéristique ou d'une valeur de combat, ou `null` si elle est inconnue.
 * @param {string} key Nom de la variable, sans « @ » ni préfixe.
 * @returns {string|null}
 */
function describeStat(key) {
  if (ABILITIES.includes(key)) return game.i18n.localize(`CO.abilities.short.${key}`)
  return STATS.includes(key) ? localize(`stat.${key}`) : null
}

/**
 * Remplace les variables d'une formule par leur nom. Une variable inconnue reste telle quelle, pour ne pas masquer une erreur de saisie.
 * @param {string} formula Formule configurée (ex. « 1d4° + @for »).
 * @returns {string} Formule lisible (ex. « 1d4° + FOR »).
 */
export function describeFormula(formula) {
  return String(formula ?? "")
    .replace(VARIABLE, (token) => {
      const [, name, list] = token.match(/^@([a-zA-Z.]+)(?:\[([^\]]*)\])?$/)
      if (name === "rang" || name === "rank") return list === undefined ? localize("rank") : format("rankList", { values: list.split(",").join(" / ") })
      if (name === "toutrang" || name === "allrank") return format("allRank", { rank: list })
      if (name === "nivmod") {
        const [level, value] = list.split(",")
        return format("levelMod", { level, value })
      }
      if (name === "arme.dmg") return localize("weaponDamage")
      if (name === "arme.skill") return localize("weaponAttack")

      const [prefix, key] = name.split(".")
      if (key && ["cible", "oppose", "master"].includes(prefix)) {
        const stat = describeStat(key)
        return stat ? format(prefix === "master" ? "ofMaster" : "ofTarget", { stat }) : token
      }
      return describeStat(name) ?? token
    })
    .replace(/\s*([+*/])\s*/g, " $1 ")
    .replace(/(\S)\s*-\s*/g, "$1 - ")
    .replace(/^\s*\+\s*/, "")
    .trim()
}

/**
 * Formule lisible, suivie de sa valeur pour l'acteur quand elle apporte quelque chose : « 1d4° + FOR (1d6 + 2) ».
 * @param {string} formula Formule configurée.
 * @param {(formula: string) => string|null} evaluate Valeur de la formule pour l'acteur, ou `null`.
 * @returns {string}
 */
function describeWithValue(formula, evaluate) {
  const text = describeFormula(formula)
  const value = evaluate(formula)
  return value === null || compact(value) === compact(text) ? text : `${text} (${value})`
}

/**
 * Décrit le jet d'attaque : type, bonus, puis difficulté.
 * @param {object} resolver La résolution.
 * @param {string|undefined} attackType Type d'attaque (`melee`, `ranged` ou `magical`).
 * @param {(formula: string) => string|null} evaluate Valeur d'une formule pour l'acteur.
 * @returns {string}
 */
function describeAttack(resolver, attackType, evaluate) {
  const formula = String(resolver.skill?.formula ?? "").trim()
  const difficulty = String(resolver.skill?.difficulty ?? "").trim()

  let attack = localize(`attack.${attackType ?? "other"}`)
  if (!isEmptyFormula(formula)) {
    const value = evaluate(formula)
    // Le type d'attaque dit déjà le nom de la variable seule : il ne reste que sa valeur
    if (/^@(atc|atd|atm|arme\.skill)$/.test(formula) && attackType) {
      if (value !== null) attack += ` ${signed(value)}`
    } else if (/^[+-]?\d+$/.test(formula)) attack += ` ${signed(formula)}`
    else if (/^@(atc|atd|atm|arme\.skill)\s*[+-]/.test(formula) && attackType) {
      // « Attaque de contact + CHA (+7) » : le nom de la variable de tête est déjà dit
      const [, sign, bonus] = formula.match(/^@[a-z.]+\s*([+-])\s*(.*)$/s)
      attack += ` ${sign} ${describeFormula(bonus)}${value === null ? "" : ` (${signed(value)})`}`
    } else attack += ` : ${describeWithValue(formula, evaluate)}`
  }
  if (isEmptyFormula(difficulty)) return format("sentence", { text: attack })

  // « la DEF de la cible » quand la difficulté se résume à une valeur de la cible, sinon la formule
  const targetStat = difficulty.match(/^@(?:cible|oppose)\.([a-zA-Z]+)$/)?.[1]
  const hasPhrase = targetStat && [...ABILITIES, ...STATS].includes(targetStat)
  const against = hasPhrase ? localize(`targetStat.${targetStat}`) : describeWithValue(difficulty, evaluate)
  if (difficulty.includes("@oppose")) return format("attackOpposed", { attack, difficulty: against })
  return format(difficulty.includes("@cible") ? "attackAgainst" : "attackDifficulty", { attack, difficulty: against })
}

/**
 * Décrit les dommages : « 1d4° + FOR (1d6 + 2) DM tranchants + 1d6 DM de feu (non doublés en critique) ».
 * @param {Array<object>} parts Composantes de dommages.
 * @param {boolean} canCrit La résolution peut-elle être critique ?
 * @param {(formula: string) => string|null} evaluate Valeur d'une formule pour l'acteur.
 * @returns {{ damage: string, qualities: string }} Texte des dommages et propriétés communes à toutes les composantes.
 */
function describeDamage(parts, canCrit, evaluate) {
  const { parts: displayed, commonQualitiesLabel } = formatDamageParts(parts)
  const damage = displayed
    .map((part) => {
      const notes = [part.qualitiesLabel, canCrit && part.isBonusDice ? localize("notDoubled") : ""].filter(Boolean).join(", ")
      return `${describeWithValue(part.formula, evaluate)} ${describeDamageType(part.damageType)}${notes ? ` (${notes})` : ""}`
    })
    .join(" + ")
  return { damage, qualities: commonQualitiesLabel }
}

/**
 * « DM de feu », « DM tranchants »… Un type ajouté par un module, sans tournure prévue, donne « DM (Libellé) ».
 * @param {string} damageType Identifiant du type.
 * @returns {string}
 */
function describeDamageType(damageType) {
  if (!damageType) return localize("damage")
  const key = `CO.damage.phrase.${damageType}`
  if (game.i18n.has(key)) return game.i18n.localize(key)
  const type = SYSTEM.DAMAGE_TYPES[damageType]
  return `${localize("damage")} (${type ? game.i18n.localize(type.label) : damageType})`
}

/**
 * Décrit les cibles, ou renvoie une chaîne vide si elles vont de soi.
 * @param {object} target Configuration des cibles.
 * @param {(formula: string) => string|null} evaluate Valeur d'une formule pour l'acteur.
 * @returns {string}
 */
function describeTarget({ type, scope, number }, evaluate) {
  if (type === SYSTEM.RESOLVER_TARGET.self.id) return localize("target.self")
  if (type === SYSTEM.RESOLVER_TARGET.single.id) return scope === SYSTEM.RESOLVER_SCOPE.all.id ? "" : localize(`target.single.${scope}`)
  if (type !== SYSTEM.RESOLVER_TARGET.multiple.id) return ""
  return isEmptyFormula(number) ? localize(`target.unlimited.${scope}`) : format(`target.multiple.${scope}`, { number: describeWithValue(number, evaluate) })
}

/**
 * Décrit l'effet supplémentaire : déclenchement, états, dommages ou soins, modificateurs de l'action et durée.
 * @param {object} resolver La résolution.
 * @param {object} action L'action.
 * @param {(formula: string) => string|null} evaluate Valeur d'une formule pour l'acteur.
 * @param {string} elementType Type des DM de l'effet.
 * @returns {string} Chaîne vide si aucun effet ne peut être posé.
 */
function describeEffect(resolver, action, evaluate, elementType) {
  const { active, applyOn, statuses, formula, formulaType, unit, duration, successThreshold } = resolver.additionalEffect
  if (!active) return ""
  // Ces types ne posent l'effet que s'il s'applique toujours
  const { auto, heal, buffDebuff } = SYSTEM.RESOLVER_TYPE
  if ([auto.id, heal.id, buffDebuff.id].includes(resolver.type) && applyOn !== SYSTEM.RESOLVER_RESULT.always.id) return ""

  const contents = [...(statuses ?? [])]
    .filter(Boolean)
    .map((id) => (SYSTEM.RESOLVER_ADDITIONAL_EFFECT_STATUS[id] ? game.i18n.localize(SYSTEM.RESOLVER_ADDITIONAL_EFFECT_STATUS[id].label) : id))
  if (!isEmptyFormula(formula)) {
    const text = describeWithValue(formula, evaluate)
    const isHeal = formulaType === SYSTEM.RESOLVER_FORMULA_TYPE.heal.id
    const amount = isHeal ? format("effect.heal", { formula: text }) : `${text} ${describeDamageType(elementType)}`
    contents.push(unit === SYSTEM.COMBAT_UNITE.instant.id ? amount : format("effect.perRound", { amount }))
  }
  if (action?.modifiers?.length > 0) contents.push(localize("effect.modifiers"))
  if (contents.length === 0) contents.push(localize("effect.marker"))

  let durationText = ""
  if (unit === SYSTEM.COMBAT_UNITE.unlimited.id || unit === SYSTEM.COMBAT_UNITE.combat.id) durationText = localize(`duration.${unit}`)
  else if (unit === SYSTEM.COMBAT_UNITE.round.id || unit === SYSTEM.COMBAT_UNITE.second.id) {
    // Une durée vide ou nulle vaut 1 au moment de poser l'effet
    const value = isEmptyFormula(duration) ? "1" : describeWithValue(duration, evaluate)
    durationText = format(`duration.${unit}${value === "1" ? "One" : ""}`, { duration: value })
  }

  const when = format(`when.${applyOn}`, { threshold: successThreshold ?? "" })
  return format("sentence", { text: `${when} : ${[contents.join(", "), durationText].filter(Boolean).join(", ")}` })
}

/**
 * Résume une résolution en français, une phrase par ligne.
 *
 * Fonction sans accès aux documents Foundry, pour être testable en dehors du jeu : les valeurs propres à l'acteur sont fournies par l'appelant.
 *
 * @param {object} resolver La résolution.
 * @param {object} [options={}]
 * @param {object} [options.action] L'action qui la porte.
 * @param {Array<object>} [options.damageParts=[]] Composantes de dommages (`Resolver.getConfiguredDamageParts`).
 * @param {string} [options.effectElementType] Type des DM de l'effet supplémentaire, par défaut celui de la résolution.
 * @param {string} [options.attackType] Type d'attaque (`Utils.getAttackTypeFromFormula`).
 * @param {number} [options.critical=20] Seuil de critique.
 * @param {(formula: string) => string|null} [options.evaluate] Valeur d'une formule pour l'acteur, `null` si elle n'est pas calculable.
 * @returns {string[]}
 */
export function describeResolver(resolver, { action, damageParts = [], effectElementType, attackType, critical = 20, evaluate = () => null } = {}) {
  const { attack, auto, heal, save, consumable, buffDebuff } = SYSTEM.RESOLVER_TYPE
  if (resolver.type === consumable.id) return [localize("consumable")]

  const lines = []
  const { damage, qualities } = describeDamage(damageParts, resolver.type === attack.id, evaluate)

  if (resolver.type === attack.id) {
    lines.push(describeAttack(resolver, attackType, evaluate))
    if (resolver.bonusDiceAdd !== resolver.malusDiceAdd) lines.push(localize(resolver.bonusDiceAdd ? "bonusDice" : "malusDice"))
    if (critical < 20) lines.push(format("critical", { critical }))
    if (resolver.hasAttackSuccessThreshold && resolver.attackSuccessThreshold) lines.push(format("autoSuccess", { threshold: resolver.attackSuccessThreshold }))
    if (damage) lines.push(format("inflicts", { damage }))
  } else if (resolver.type === auto.id) {
    if (damage) lines.push(format("inflictsAuto", { damage }))
  } else if (resolver.type === save.id) {
    const ability = resolver.saveAbility ? game.i18n.localize(`CO.abilities.long.${resolver.saveAbility}`) : "?"
    const isSelf = resolver.target.type === SYSTEM.RESOLVER_TARGET.self.id
    lines.push(format(isSelf ? "saveSelf" : "save", { ability, difficulty: describeWithValue(resolver.saveDifficulty, evaluate) || "?" }))
    if (damage) lines.push(format(resolver.halfDmgOnSave ? "inflictsHalf" : "inflictsNoSave", { damage }))
  } else if (resolver.type === heal.id && !isEmptyFormula(resolver.skill?.formula)) {
    // Un soin négatif sert de coût en PV (« -2d4° »)
    const [, isCost, amount] = String(resolver.skill.formula).match(/^\s*(-(?=[^+-]*$))?(.*)$/s)
    lines.push(format(isCost ? "healCost" : "heal", { formula: describeWithValue(amount, evaluate) }))
  }
  if (damage && qualities) lines.push(format("qualities", { qualities }))

  const effect = describeEffect(resolver, action, evaluate, effectElementType ?? resolver.additionalEffect?.elementType)
  if (effect) lines.push(effect)
  else if (resolver.type === buffDebuff.id) lines.push(localize("noEffect"))

  const target = resolver.type === heal.id && resolver.target.type === SYSTEM.RESOLVER_TARGET.none.id ? localize("target.self") : describeTarget(resolver.target, evaluate)
  if (target && lines.length > 0) lines.push(target)
  return lines
}

/**
 * Met en forme un ou plusieurs résumés pour une infobulle. Le texte saisi par l'utilisateur est échappé.
 * @param {string[][]} summaries Lignes de chaque résolution.
 * @returns {string} HTML, ou une chaîne vide s'il n'y a rien à décrire.
 */
export function formatSummaryTooltip(summaries) {
  const escape = (text) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)
  return summaries
    .filter((lines) => lines.length > 0)
    .map((lines) => `<p>${lines.map(escape).join("<br>")}</p>`)
    .join("")
}
