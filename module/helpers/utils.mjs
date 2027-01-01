import { SYSTEM } from "../config/system.mjs"
import { findAutomaticCriticalStatus } from "./status-rules.mjs"
import { prepareEncounterAttack } from "./encounter-attack.mjs"
import { recomputeOpposedTarget } from "./opposed-outcome.mjs"

export default class Utils {
  /** Score effectif commun à l'aperçu de la rencontre et au dialogue de jet. */
  static prepareEncounterAttack(actor, item, { formula = "0", expandedFormula, resolvedFormula } = {}) {
    const expanded = expandedFormula ?? this.evaluateFormulaCustomValues(actor, formula, item.uuid)
    const resolved = resolvedFormula ?? Roll.replaceFormulaData(expanded, actor.getRollData())
    const combatKey = item.system.isContact ? "melee" : item.system.isRanged ? "ranged" : item.system.isMagic ? "magic" : undefined
    const result = prepareEncounterAttack({
      formula: expanded,
      resolvedFormula: resolved,
      combatKey,
      combatValue: actor.system.combat[combatKey]?.value ?? 0,
      evaluate: (expression) => {
        try {
          const roll = new Roll(expression)
          return roll.isDeterministic ? roll.evaluateSync().total : undefined
        } catch {
          return undefined
        }
      },
    })
    // Les formules sont du texte utilisateur, même dans une infobulle HTML.
    const escape = (value) => foundry.utils.escapeHTML(String(value))
    const originalFormula = String(formula).trim() || "0"
    result.tooltip =
      originalFormula === result.resolvedFormula
        ? `${game.i18n.localize("CO.ui.encounterAttackBase")} : ${escape(result.resolvedFormula)}`
        : `${game.i18n.localize("CO.ui.encounterAttackFormula")} : ${escape(originalFormula)} → ${escape(result.resolvedFormula)}`
    // Détail de l'ajustement (états, modificateurs, bonus de la fiche), puis le total
    if (result.adjustment !== 0) result.tooltip += `<br>${actor.system.combat[combatKey].tooltipValue}${game.i18n.localize("CO.ui.total")} : ${escape(result.display)}`
    return result
  }

  /**
   * Generates a tooltip string based on the provided name and value.
   *
   * @param {string} name The name to be included in the tooltip.
   * @param {number} value The value to be included in the tooltip.
   * @returns {string} "Nom : valeur " the formatted tooltip string if both name and value are valid, otherwise an empty string.
   */
  static getTooltip(name, value) {
    if (name !== "" && value !== 0) {
      return `${name} : ${value}<br />`
    }
    return ""
  }

  /**
   * Joins an array of evaluated modifier formula terms into a valid Roll formula fragment.
   * Each term is normalized to always start with an explicit operator (+ or -).
   * @param {Array<string|number>} terms Evaluated modifier values (e.g. ["+ 1d6", "2d6", "- 2"])
   * @returns {string} A valid formula fragment (e.g. "+ 1d6 + 2d6 - 2") or "0" if no valid terms
   */
  static joinFormulaTerms(terms) {
    const normalized = []
    for (const term of terms) {
      const str = String(term).trim()
      if (!str || str === "0") continue
      if (str.startsWith("+") || str.startsWith("-")) {
        normalized.push(str)
      } else {
        normalized.push(`+ ${str}`)
      }
    }
    if (normalized.length === 0) return "0"
    return normalized.join(" ")
  }

  /**
   * Logs a message with the system description.
   *
   * @param {string} message The message to log.
   * @returns {string} The formatted log message.
   */
  static log(message) {
    return `${SYSTEM.SYSTEM_DESCRIPTION} | ${message}`
  }

  /**
   * Retrieves the localized name of an ability.
   *
   * @param {string} ability The ability identifier.
   * @returns {string} The localized name of the ability.
   */
  static getAbilityName(ability) {
    return game.i18n.localize(`CO.abilities.long.${ability}`)
  }

  static isDamageType(target) {
    return [SYSTEM.MODIFIERS_TARGET.damMelee.id, SYSTEM.MODIFIERS_TARGET.damRanged.id, SYSTEM.MODIFIERS_TARGET.damMagic.id].includes(target)
  }

  static isRecoveryType(target) {
    return [SYSTEM.MODIFIERS_TARGET.recoveryFast.id, SYSTEM.MODIFIERS_TARGET.recoveryFull.id].includes(target)
  }

  /**
   * Lit un champ d'un état d'interface mémorisé dans le localStorage du navigateur, sous la forme d'un objet JSON (ex. `{ "expanded": false }`).
   *
   * @param {string} key La clé localStorage (ex. `co-${actorId}-currencies`).
   * @param {string} field Le champ de l'objet mémorisé (ex. `expanded`).
   * @param {*} defaultValue La valeur par défaut, retournée si la clé ou le champ est absent, si sa valeur n'est pas du même type, ou en cas d'erreur.
   * @returns {*} La valeur mémorisée ou la valeur par défaut.
   */
  static getStoredState(key, field, defaultValue) {
    try {
      const stored = localStorage.getItem(key)
      if (stored !== null) {
        const value = JSON.parse(stored)?.[field]
        if (typeof value === typeof defaultValue) return value
      }
    } catch (e) {
      // Ignore localStorage errors
    }
    return defaultValue
  }

  /**
   * Mémorise un champ d'un état d'interface dans le localStorage du navigateur, en conservant les autres champs de l'objet.
   * Si une valeur par défaut est fournie et que la valeur lui est égale, l'entrée est supprimée : seul un état différent du défaut est stocké.
   *
   * @param {string} key La clé localStorage.
   * @param {string} field Le champ de l'objet mémorisé.
   * @param {*} value La valeur à mémoriser.
   * @param {*} [defaultValue] La valeur par défaut, qui n'est pas stockée.
   */
  static setStoredState(key, field, value, defaultValue) {
    try {
      if (defaultValue !== undefined && value === defaultValue) {
        localStorage.removeItem(key)
        return
      }
      const stored = localStorage.getItem(key)
      const state = stored !== null ? JSON.parse(stored) : {}
      state[field] = value
      localStorage.setItem(key, JSON.stringify(state))
    } catch (e) {
      console.error(Utils.log(`Error updating localStorage for key ${key}`), e)
    }
  }

  /**
   * Retrieves the expanded state of a section from localStorage.
   *
   * @param {string} key The localStorage key (e.g. `co-${actorId}-paths-${slug}`).
   * @param {boolean} [defaultValue=true] The default value if the key is not found or an error occurs.
   * @returns {boolean} The expanded state.
   */
  static getExpandedState(key, defaultValue = true) {
    return Utils.getStoredState(key, "expanded", defaultValue)
  }

  /**
   * Toggles the expanded state of a section in localStorage.
   *
   * @param {string} key The localStorage key.
   * @param {boolean} [defaultValue=true] The state of a section without stored state : must match the default value given to getExpandedState for the same key.
   */
  static toggleExpandedState(key, defaultValue = true) {
    Utils.setStoredState(key, "expanded", !Utils.getExpandedState(key, defaultValue))
  }

  /**
   * Removes an expanded state entry from localStorage.
   *
   * @param {string} key The localStorage key.
   */
  static removeExpandedState(key) {
    try {
      localStorage.removeItem(key)
    } catch (e) {
      // Ignore localStorage errors
    }
  }

  /**
   * Résout une référence de cible de chat vers les objets Foundry utiles.
   *
   * Priorité de résolution : Token de scène exact, puis acteur, puis token actif de l'acteur.
   * Retourne `null` si la cible ne peut pas être résolue.
   *
   * @param {string} targetUuid UUID de la cible stocké dans le message.
   * @returns {{uuid: string, document: Document|null, actor: Actor|null, tokenDocument: TokenDocument|null, token: Token|null, scene: Scene|null, canObserve: boolean, canLocate: boolean, canControl: boolean}|null}
   */
  static resolveChatTargetReference(targetUuid) {
    if (!targetUuid) return null

    let document = null
    let tokenDocument = null
    let actor = null
    let scene = null

    try {
      document = fromUuidSync(targetUuid)
    } catch (error) {
      document = null
    }

    if (document?.documentName === "Token") {
      tokenDocument = document
      scene = tokenDocument.parent ?? null
      actor = tokenDocument.actor ?? null
    } else if (document?.documentName === "Actor") {
      actor = document
    }

    if (!tokenDocument) {
      try {
        const parsedUuid = foundry.utils.parseUuid(targetUuid)
        if (parsedUuid?.primaryType === "Scene" && parsedUuid?.type === "Token") {
          scene = game.scenes.get(parsedUuid.primaryId) ?? null
          tokenDocument = scene?.tokens.get(parsedUuid.id) ?? null
          actor = tokenDocument?.actor ?? actor
        }
      } catch (error) {
        // Ignore malformed UUIDs and keep fallback resolution below.
      }
    }

    let token = tokenDocument?.object ?? null
    if (!token && actor) {
      const activeTokens = actor.getActiveTokens?.() ?? []
      token = activeTokens.find((candidate) => candidate.scene === canvas?.scene) ?? activeTokens[0] ?? null
      tokenDocument = token?.document ?? tokenDocument
      scene = tokenDocument?.parent ?? scene
    }

    if (!actor && token?.actor) actor = token.actor
    if (!document) document = tokenDocument ?? actor ?? null

    const canObserve = actor ? actor.testUserPermission(game.user, "OBSERVER") : false
    const canLocate = !!token && (game.user.isGM || token.isVisible || canObserve)
    const canControl = !!tokenDocument?.testUserPermission?.(game.user, CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER)

    return {
      uuid: targetUuid,
      document,
      actor,
      tokenDocument,
      token,
      scene,
      canObserve,
      canLocate,
      canControl,
    }
  }

  /**
   * Évalue un modificateur basé sur la formule fournie.
   *
   * @param {Object} actor L'objet acteur contenant les données pertinentes.
   * @param {string} formula La formule à évaluer.
   * @param {Object} source L'objet source pour les valeurs personnalisées.
   * @returns {number} Le résultat de la formule évaluée ou 0 si invalide.
   */
  static evaluateCoModifier(actor, formula, source) {
    if (formula === "" || formula.match("\\d+[d|D]\\d+")) return 0

    let newFormula = formula
    // Formule avec des raccourcis
    if (formula.includes("@")) {
      newFormula = Utils.evaluateFormulaCustomValues(actor, formula, source)
      newFormula = Roll.replaceFormulaData(newFormula, actor.getRollData())
    }

    // Evalue le résultat final : la formule évaluée peut être "1" ou "--1+2"
    const resultat = new Roll(newFormula).evaluateSync().total
    return resultat ?? 0
  }

  /**
   * Évalue un modificateur basé sur la formule fournie.
   *
   * @param {Object} actor L'objet acteur contenant les données pertinentes.
   * @param {string} formula La formule à évaluer.
   * @param {Object} source L'objet source pour les valeurs personnalisées.
   * @returns {string} Le résultat de la formule évaluée.
   */
  static evaluateCoModifierWithDiceValue(actor, formula, source) {
    if (formula === "") return "0"

    let newFormula = formula
    // Formule avec des raccourcis
    if (formula.includes("@")) {
      newFormula = Utils.evaluateFormulaCustomValues(actor, formula, source)
      newFormula = Roll.replaceFormulaData(newFormula, actor.getRollData())
    }
    if (newFormula.includes("°")) {
      newFormula = Utils._replaceEvolvingDice(actor, newFormula)
    }
    return newFormula
      .replaceAll(/\+-/g, " - ")
      .replaceAll(/\+\+/g, " + ")
      .replaceAll(/([+-])/g, " $1 ")
      .trim()
  }

  /**
   * Pour un acteur, évalue une formule  en remplaçant les valeurs custom pour le rang ou le dé évolutif
   * Gère : @rank, @rang, @allrank, @toutrang, @arme.dmg, @arme.skill, d4° (dé évolutif), @nivmod
   * @param {*} actor : l'acteur concerné
   * @param {*} formula : une formule de type texte qui peut potentiellement contenir des @rank/@rang ou du dé évolutif
   * @param {UUID} sourceUuid The item source's UUID : used for the #rank
   * @returns {string} la formule avec les éléments remplacés
   */
  static evaluateFormulaCustomValues(actor, formula, sourceUuid = null) {
    let replacedFormula = foundry.utils.duplicate(formula)
    // @nivmod[niv, mod] permet de dire par exemple +1 au niveau 10
    if (replacedFormula.includes("@nivmod")) {
      replacedFormula = this._replaceLevelModValue(actor, replacedFormula)
    }
    // @arme est traité en premier car elle peut elle même contenir des dés evolutifs ou des notion de @rang !
    // Cas du @arme qui remplace par les dommages de l'action principale de la première arme équipée
    if (replacedFormula.includes("@arme.dmg")) {
      const weapon = actor.equippedWeapons[0]
      if (weapon) {
        const dmg = weapon.system.damage
        if (dmg) replacedFormula = replacedFormula.replace("@arme.dmg", dmg)
      } else {
        // Pas d'arme équipée donc on prend les dommages à mains nues (1d3)
        replacedFormula = replacedFormula.replace("@arme.dmg", "1d3")
      }
    }
    // Cas du @arme qui remplace par la formule d'attaque de la première arme équipée
    if (replacedFormula.includes("@arme.skill")) {
      const weapon = actor.equippedWeapons[0]
      if (weapon) {
        const skill = weapon.system.skill
        if (skill) replacedFormula = replacedFormula.replace("@arme.skill", skill)
      } else {
        // Pas d'arme équipée donc on prend la formule d'attaque à mains nues (@atc)
        replacedFormula = replacedFormula.replace("@arme.skill", "@atc")
      }
    }
    // Cas du rang qui remplace par le rang dans la voie
    if (replacedFormula.includes("@rank") || replacedFormula.includes("@rang")) {
      if (sourceUuid) replacedFormula = this._replaceRank(actor, replacedFormula, sourceUuid)
    }
    // Cas qui remplacé @allrank[level] par le nombre de fois que le rang level est atteint dans une des voies du profil
    if (replacedFormula.includes("@allrank") || replacedFormula.includes("@toutrang")) {
      if (sourceUuid) replacedFormula = this._replaceAllRank(actor, replacedFormula, sourceUuid)
    }
    // Cas du dé évolutif qui remplace par le dé correspondant au niveau de l'acteur
    if (replacedFormula.includes("d4°")) {
      replacedFormula = Utils._replaceEvolvingDice(actor, replacedFormula)
    }
    return replacedFormula
  }

  /**
   * Retourne un texte dans lequel on a remplacé le dé évolutif par le dé qu'il devrait y avoir selon le niveau de l'acteur
   * @param {*} actor L'acteur concerné
   * @param {*} content Le texte contenant un dé évolutif
   * @returns {string} Le texte avec le vrai dé à utiliser
   */
  static _replaceEvolvingDice(actor, content) {
    let result

    const level = actor.type === "character" ? actor.system.attributes.level : actor.system.attributes.nc

    // 1. valeur de base par la règle
    let curseur = 0
    if (level >= 6) curseur = 1
    if (level >= 9) curseur = 2
    if (level >= 12) curseur = 3
    if (level >= 15) curseur = 4

    // 2. application des modificateurs collectés
    let modif = actor.system.computeTotalModifiersByTarget(actor.system.attributeModifiers, SYSTEM.MODIFIERS_TARGET.improvedDice.id)
    if (modif) {
      curseur += modif.total
      if (curseur > 5) curseur = 5
      if (curseur < 0) curseur = 0
    }

    result = content.replaceAll("d4°", SYSTEM.EVOLVING_DICES[curseur])
    return result
  }

  /**
   * Retourne un texte dans lequel on a remplacé le rang dans une categorie par sa valeur
   * La syntaxe peut être @rank ou @rang ou @rank[1,1,1,2,0] ou @rang[1,1,1,2,0] pour un bonus de 1 au rang 1 et de 1 au rang 4
   * C'est la valeur du rang qui est remplacée par le rang de la voie dans laquelle on se trouve
   * Il est possible d'écrire un nomnbre ou un dé (d4)
   * @param {*} actor : acteur concerné
   * @param {*} content : le texte contenant une référence à un rang
   * @param {UUID} source The item source's UUID : used for the #rank Actor.primaryId.Item.id
   */
  static _replaceRank(actor, content, source) {
    if (CONFIG.debug.co2?.rolls) console.debug(Utils.log(`Utils - _replaceRank `), actor, content, source)
    const id = foundry.utils.parseUuid(source)?.id

    let itemSource = actor.items.get(id)
    if (!itemSource || itemSource.type !== "capacity") return content

    // Si on est sur une capacité enfant, on dépend du rang du parent
    if (itemSource.system.parentCapacity) {
      const { id } = foundry.utils.parseUuid(itemSource.system.parentCapacity)
      itemSource = actor.items.get(id)
    }

    let rank
    const pathUuid = itemSource.system.path

    // Cas des capacités hors voies : on prend directement le rang de la capacité
    if (!pathUuid) rank = itemSource.system.rank
    else {
      const pathId = foundry.utils.parseUuid(pathUuid)?.id
      if (!pathId) rank = null
      const path = actor.items.get(pathId)
      rank = path?.system.rank ?? 0
    }

    if (!rank) return content

    // Cas @rank[x,x,x,x,x,x,x,x]
    // ex : @rang[1d6,1d8,1d10,1d12,2d6], pour le rang 5 remplace par 2d6
    // Géré en premier pour éviter un remplacement de @rank avant le remplacement de @rank[x,x,x,x,x,x,x,x]
    let regexBracket = /@rank\[(.*?)\]/
    if (regexBracket.test(content)) {
      // Utilisation de replace avec une fonction de rappel pour extraire la valeur
      content = content.replace(regexBracket, (match, values) => {
        // Séparer la chaîne en tableau
        const arrayValues = values
          .split(",")
          .map((n) => n)
          .slice(0, rank) // Prendre uniquement les rank premiers éléments

        // Valeur du rang
        return arrayValues[rank - 1]
      })
    }
    regexBracket = /@rang\[(.*?)\]/
    if (regexBracket.test(content)) {
      // Utilisation de replace avec une fonction de rappel pour extraire la valeur
      content = content.replace(regexBracket, (match, values) => {
        // Séparer la chaîne en tableau
        const arrayValues = values
          .split(",")
          .map((n) => n)
          .slice(0, rank) // Prendre uniquement les rank premiers éléments

        // Valeur du rang
        return arrayValues[rank - 1]
      })
    }

    // Cas @rank : remplace par le rang dans la voie
    let regexSimple = /@rank/
    if (regexSimple.test(content)) {
      content = content.replace("@rank", rank)
    }
    regexSimple = /@rang/
    if (regexSimple.test(content)) {
      content = content.replace("@rang", rank)
    }

    return content
  }

  /**
   * Retourne un texte dans lequel on a remplacé @allrank[level] par le nombre de fois que ce rang est atteint dans une voie de ce profil
   * @param {*} actor : acteur concerné
   * @param {*} content : le texte contenant une référence à un rang
   * @param {UUID} source The item source's UUID : used for the #rank
   */
  static _replaceAllRank(actor, content, source) {
    if (CONFIG.debug.co2?.rolls) console.debug(Utils.log(`Utils - _replaceAllRank `), actor, content, source)
    const id = foundry.utils.parseUuid(source)?.id

    let itemSource = actor.items.get(id)
    if (!itemSource || itemSource.type !== "capacity") return content

    // Si on est sur une capacité enfant on depend du rang du parent
    if (itemSource.system.parentCapacity) {
      const { id } = foundry.utils.parseUuid(itemSource.system.parentCapacity)
      itemSource = actor.items.get(id)
    }

    let startRank = content.includes("@allrank") ? content.substring(content.indexOf("@allrank")) : content.substring(content.indexOf("@toutrang"))
    let targetRank = startRank.substring(startRank.indexOf("[") + 1, startRank.indexOf("]"))
    if (targetRank) {
      const rank = parseInt(targetRank)
      if (rank && rank > 0 && rank <= 8) {
        // Limitation actuelle : marche uniquement pour les voies du profil principal
        const profile = actor.system.profile
        if (profile) {
          let compteur = 0
          // Toutes les voies du profil qui ont atteint le rang demandé
          profile.system.paths.forEach((p) => {
            const id = foundry.utils.parseUuid(p)?.id
            const path = actor.items.get(id)
            if (path && path.system.rank >= rank) compteur += 1
          })
          content = content.includes("@allrank") ? content.replace(`@allrank[${targetRank}]`, compteur) : content.replace(`@toutrang[${targetRank}]`, compteur)
        } else {
          console.error("_replaceAllRank - Le profil principale du personnage n'a pas pu être récupéré")
        }
      }
    }
    return content
  }

  /**
   * Retourne un texte dans lequel on a remplacé @modniv[niv,modificateur] par le modificateur si le niveau du PJ est égal ou supérieur à cette valeur
   * @param {*} actor : acteur concerné
   * @param {*} content : le texte contenant une référence à un rang
   */
  static _replaceLevelModValue(actor, content) {
    if (CONFIG.debug.co2?.rolls) console.debug(Utils.log(`Utils - _replaceLevelModValue `), actor, content)
    if (content === "" || content.match("@nivmod'[[0-9]{1,},[0-9]{1,}']")) {
      return content // Vérifie le formatage de la variable on sort si pas bien formaté
    }

    let startNiv = content.substring(content.indexOf("@nivmod"))

    let targetNivMod = startNiv.substring(startNiv.indexOf("[") + 1, startNiv.indexOf("]"))
    let targetNiv = targetNivMod.substring(0, targetNivMod.indexOf(","))
    let targetMod = targetNivMod.substring(targetNivMod.indexOf(",") + 1)

    if (actor.system.attributes.level >= Number(targetNiv))
      // Si on est supérieur ou égal on ajoute le modificateur
      content = content.replace(`@nivmod[${targetNiv},${targetMod}]`, targetMod)
    else content = content.replace(`@nivmod[${targetNiv},${targetMod}]`, "0") // Sinon on retire la variable dela formule
    return content
  }

  /**
   * Determines the attack type based on the provided formula string.
   *
   * @param {string} formula The formula string to evaluate.
   * @returns {string|undefined} The ID of the attack type (melee, ranged, or magic) if found, otherwise undefined.
   * @param {string} actionType The action type to consider if the formula contains @arme.skill.
   */
  static getAttackTypeFromFormula(formula, actionType) {
    if (formula.includes("@atc")) return SYSTEM.ACTION_TYPES.melee.id
    if (formula.includes("@atd")) return SYSTEM.ACTION_TYPES.ranged.id
    if (formula.includes("@atm")) return SYSTEM.ACTION_TYPES.magical.id
    if (formula.includes("@arme.skill")) {
      if (actionType === SYSTEM.ACTION_TYPES.melee.id) return SYSTEM.ACTION_TYPES.melee.id
      if (actionType === SYSTEM.ACTION_TYPES.ranged.id) return SYSTEM.ACTION_TYPES.ranged.id
      if (actionType === SYSTEM.ACTION_TYPES.magical.id) return SYSTEM.ACTION_TYPES.magical.id
    }
    return undefined
  }

  /**
   * Calcul la somme d'un tableau de valeurs positives ou négatives
   *
   * @param {*} array Un tableau de valeurs
   * @returns {int} 0 ou la somme des valeurs
   */
  static addAllValuesFromArray(array) {
    return array.length > 0 ? array.reduce((acc, curr) => acc + curr, 0) : 0
  }

  /**
   * Evaluates the given formula to find the opposite value.
   *
   * This function checks if the formula contains the "@oppose" keyword.
   * If found, it extracts and returns the value following "@oppose.".
   * If the keyword is not present, it returns undefined.
   *
   * @param {string} formula The formula string to evaluate.
   * @param {object} actor
   * @returns {string|undefined} The extracted opposite value or undefined if not found.
   */
  static evaluateOppositeFormula(formula, actor) {
    if (!formula.includes("@oppose")) return undefined
    const regex = /@oppose\.([^\s]+)/
    const match = formula.match(regex)
    let result = undefined
    if (match) {
      result = match[1]
    }
    const rollData = actor.getRollData()
    if (foundry.utils.hasProperty(rollData, result)) {
      return foundry.utils.getProperty(rollData, result)
    }
    return undefined
  }

  /**
   * Evalue la formule donnée pour trouver les valeurs d'un master pour un companion.
   *
   * Cette fonction vérifie les formule qui contiennent le mot clef "@master".
   * Si trouvé, On l'extrait et on cherche le "@master. correspondant".
   * Si le mot clef n'est pas présent, retourne undefined.
   *
   * @param {string} formula La formule à évaluer.
   * @param {object} actor Le maître du compagnon
   * @returns {string|undefined} La valeur extraite de master ou undefined si non trouvé.
   */
  static evaluateMasterFormula(formula, actor) {
    if (!formula.includes("@master")) return undefined
    const rollData = actor.getRollData()
    // Remplacer TOUTES les occurrences de @master.xxx
    const processedFormula = formula.replace(/@master\.([^\s\+\-\*\/\(\)]+)/g, (match, key) => {
      if (foundry.utils.hasProperty(rollData, key)) return foundry.utils.getProperty(rollData, key)
      // Repli : la clé tapée correspond au nom du champ (ex. "init", "melee", "hp") plutôt qu'au
      // raccourci interne de getRollData() (ex. "ini", "atc") ou n'a pas de raccourci du tout
      // (ex. "dr", "crit") — on retente via le chemin complet system.combat.<key>/attributes.<key>.
      if (!key.includes(".")) {
        const combatPath = `combat.${key}.value`
        if (foundry.utils.hasProperty(rollData, combatPath)) return foundry.utils.getProperty(rollData, combatPath)
        const attributePath = `attributes.${key}.value`
        if (foundry.utils.hasProperty(rollData, attributePath)) return foundry.utils.getProperty(rollData, attributePath)
      }
      return 0
    })

    // Évaluer avec Roll.safeEval
    try {
      return Roll.safeEval(processedFormula, {})
    } catch (e) {
      console.error(`Erreur dans la formule "${processedFormula}" :`, e)
      return undefined
    }
  }

  /**
   * Calcule un résultat de jet d'attaque par cible.
   *
   * @param {Array} targets Cibles acquises (format { token, actor, uuid, name }).
   * @param {string} rawDifficulty Formule brute de la difficulté (ex: "10 + @cible.con", "@oppose.int").
   * @param {number} rollTotal Total du jet d'attaque.
   * @param {Object} attackResult Résultat analysé du jet (isCritical, isFumble, isSuccessThreshold).
   * @param {object} [context] Contexte de l'attaque.
   * @param {string} [context.actionType] Type d'action (melee, ranged, magical, spell...).
   * @returns {Array} Un tableau d'objets { uuid, name, img, difficulty, isSuccess, isFailure, isCritical, isFumble, needsOppositeRoll }.
   */
  static computeTargetResults(targets, rawDifficulty, rollTotal, attackResult = {}, { actionType } = {}) {
    return targets
      .map((target) => {
        const uuid = target.uuid
        const name = target.name
        const img = target.token?.document?.texture?.src ?? target.actor?.img ?? null
        const forcedByStatus = findAutomaticCriticalStatus(target.actor?.statuses, actionType, game.system.CONST.statusRules?.incomingAttack)
        if (forcedByStatus) {
          return {
            uuid,
            name,
            img,
            difficulty: null,
            isSuccess: true,
            isFailure: false,
            isCritical: true,
            isFumble: false,
            needsOppositeRoll: false,
            forcedOutcome: "critical",
            forcedByStatus,
          }
        }
        if (rawDifficulty && rawDifficulty.includes("@oppose")) {
          return {
            uuid,
            name,
            img,
            difficulty: null,
            isSuccess: false,
            isFailure: false,
            isCritical: false,
            isFumble: false,
            needsOppositeRoll: true,
          }
        }
        let evaluatedDifficulty = null
        if (rawDifficulty) {
          try {
            let formula = rawDifficulty.replace(/@cible\./g, "@")
            formula = Roll.replaceFormulaData(formula, target.actor.getRollData())
            const evalResult = eval(formula)
            evaluatedDifficulty = parseInt(evalResult)
            if (isNaN(evaluatedDifficulty)) evaluatedDifficulty = null
          } catch (e) {
            evaluatedDifficulty = null
          }
        }
        return {
          uuid,
          name,
          img,
          ...Utils._computeOutcome(evaluatedDifficulty, rollTotal, attackResult),
          needsOppositeRoll: false,
        }
      })
      .sort((a, b) => (b.difficulty ?? 0) - (a.difficulty ?? 0))
  }

  /**
   * Recalcule isSuccess/isFailure/isCritical/isFumble pour chaque entrée targetResults
   * en conservant les `difficulty` déjà évaluées (utilisé après un point de chance).
   * Les entrées `needsOppositeRoll` sont laissées inchangées.
   *
   * @param {Array} targetResults Résultats par cible déjà calculés.
   * @param {number} rollTotal Nouveau total du jet.
   * @param {Object} attackResult Résultat analysé du jet.
   * @returns {Array} Un nouveau tableau de targetResults.
   */
  static recomputeTargetResults(targetResults, rollTotal, attackResult = {}) {
    return targetResults.map((tr) => {
      if (tr.forcedOutcome === "critical") {
        return { ...tr, isSuccess: true, isFailure: false, isCritical: true, isFumble: false, needsOppositeRoll: false }
      }
      if (tr.needsOppositeRoll) return tr
      // Test opposé déjà résolu : les critiques des deux jets comptent, pas seulement les totaux
      if (tr.opposeActorId) return recomputeOpposedTarget(tr, { ...attackResult, total: rollTotal })
      return {
        ...tr,
        ...Utils._computeOutcome(tr.difficulty, rollTotal, attackResult),
      }
    })
  }

  /**
   * Calcule le résultat d'un jet en fonction de la difficulté et du résultat de l'attaque.
   *
   * @param {number|null} difficulty Difficulté du jet.
   * @param {number} rollTotal Total du jet.
   * @param {Object} attackResult Résultat analysé du jet.
   * @returns {Object} Objet contenant les flags isSuccess, isFailure, isCritical, isFumble.
   */
  static _computeOutcome(difficulty, rollTotal, attackResult) {
    let isSuccess = false
    let isFailure = false
    if (difficulty !== null && difficulty !== undefined) {
      isSuccess = rollTotal >= difficulty
      isFailure = !isSuccess
    }
    if (attackResult.isCritical) {
      isSuccess = true
      isFailure = false
    }
    if (attackResult.isFumble) {
      isSuccess = false
      isFailure = true
    }
    if (attackResult.isSuccessThreshold) {
      isSuccess = true
      isFailure = false
    }
    return {
      difficulty,
      isSuccess,
      isFailure,
      isCritical: !!attackResult.isCritical,
      isFumble: !!attackResult.isFumble,
    }
  }

  /**
   * Retire les effets de posture défensive restés sur les acteurs lorsque plus aucun module ne les déclare.
   * Les postures ont quitté le système pour un module de contenu : sans ce nettoyage, un acteur sauvegardé
   * en défense partielle ou totale conserverait son bonus de DEF sans que rien ne l'affiche, le statut
   * n'étant plus listé sur la fiche.
   *
   * Le balayage est volontairement limité à ces deux identifiants : supprimer tout effet dont le statut est
   * inconnu effacerait les statuts de n'importe quel module temporairement désactivé.
   * À appeler au hook ready, une fois que tous les modules ont déclaré leurs statuts.
   */
  static async removeOrphanDefenseStances() {
    const orphans = ["partialDef", "fullDef"].filter((id) => !CONFIG.statusEffects.some((effect) => effect.id === id))
    if (orphans.length === 0) return

    let removed = 0
    for (const actor of game.actors) {
      const ids = actor.effects.filter((effect) => orphans.some((id) => effect.statuses.has(id))).map((effect) => effect.id)
      if (ids.length === 0) continue
      await actor.deleteEmbeddedDocuments("ActiveEffect", ids)
      removed += ids.length
    }

    if (removed > 0) ui.notifications.info(game.i18n.format("CO.notif.orphanDefenseStancesRemoved", { count: removed }))
  }
}
