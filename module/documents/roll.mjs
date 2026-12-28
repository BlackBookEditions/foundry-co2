import Utils from "../helpers/utils.mjs"
import { normalizeDamageParts, roundPartTotals } from "../helpers/damage-rules.mjs"
import { computeOpposedOutcome } from "../helpers/opposed-outcome.mjs"
import { SYSTEM } from "../config/system.mjs"
export class CORoll extends Roll {
  static ROLL_TYPE = "standard"

  /**
   * Fonction qui va analyser les valeurs du jet de dé et indiquer s'il s'agit d'un succes ou non ainsi que les infos
   * @param {*} roll
   * @param {boolean} hasAttackSuccessThreshold Indique si l'attaque avait un seuil de succès automatique
   * @param {number} attackSuccessThreshold Seuil à partir duquel on a un succès automatique
   * @returns { diceResult, total, isCritical, isFumble, difficulty, isSuccess, isFailure, isSuccessThreshold } ou {} si le roll n'est pas un COAttackRoll de type "attack" ou COSkillRoll
   */
  static analyseRollResult(roll, hasAttackSuccessThreshold = false, attackSuccessThreshold = 20) {
    let result = {}

    // Vérification du type de roll
    const isAttackRoll = roll instanceof COAttackRoll && roll.options?.type === "attack"
    const isSkillRoll = roll instanceof COSkillRoll
    const isRoll = roll instanceof Roll

    // terms[0] n'est un dé (avec "results") que pour un jet de d20 direct : un jet de dommages/soins
    // peut commencer par un ParentheticalTerm (formule entre parenthèses, ex: options tactiques), qui n'en a pas
    const diceTerm = roll.terms[0]

    if ((isAttackRoll || isSkillRoll || isRoll) && diceTerm?.results) {
      // On récupère le résultat du dé conservé
      const diceResult = diceTerm.results.find((r) => r.active).result
      const total = Math.ceil(roll.total)
      const isCritical = diceResult >= roll.options.critical
      const luckyPointUsed = roll.options?.luckyPointUsed || false
      const isFumble = diceResult === 1 && !luckyPointUsed
      let difficulty = roll.options.difficulty
      let isSuccess
      let isFailure
      let isSuccessThreshold = false
      // Si on utilise une difficulté et qu'elle a été définie
      // Si elle n'est pas saisie dans la fenêtre de dialogue, difficulty vaut ""
      if (roll.options.useDifficulty && difficulty && difficulty !== "") {
        if (!roll.options.oppositeRoll) {
          if (typeof difficulty === "string") {
            // On doit pouvoir avoir une formule dans la difficulté : ex : 10 + @cible.con
            difficulty = parseInt(eval(difficulty))
          }
          isSuccess = roll.total >= difficulty
          isFailure = roll.total < difficulty
        }
      }

      if (hasAttackSuccessThreshold && diceResult >= attackSuccessThreshold) {
        isSuccess = true // Si on aun seuil de succès automatique et que le dé est au dessus alors on a un succès
        isSuccessThreshold = true
        isFailure = false
      }
      if (isCritical) isSuccess = true
      if (isFumble) {
        isFailure = true
        isSuccess = false
      }

      result = { diceResult, total, isCritical, isFumble, difficulty, isSuccess, isFailure, isSuccessThreshold }

      // Test opposé résolu : le jet du défenseur (opposeOutcome) compte autant que celui de l'attaquant
      const defender = roll.options.opposeOutcome
      if (defender && !roll.options.oppositeRoll) {
        Object.assign(result, computeOpposedOutcome({ attacker: { total, isCritical, isFumble }, defender: { ...defender, total: Number(difficulty) } }))
        // Un point de chance de l'attaquant ne peut rien contre une réussite critique du seul défenseur
        result.isLuckyPointUseless = defender.isCritical && !isCritical
      }
    }
    return result
  }
}

export class COSkillRoll extends CORoll {
  static ROLL_TYPE = "skill"

  static DIALOG_TEMPLATE = "systems/co2/templates/dialogs/skill-roll-dialog.hbs"

  static CHAT_TEMPLATE = "systems/co2/templates/chat/skill-roll-card.hbs"

  static ROLL_CSS = ["co", "skill-roll"]

  /**
   * Affiche une boîte de dialogue pour lancer un jet de compétence et retourne le résultat du jet.
   *
   * @param {Object} dialogContext Le contexte de la boîte de dialogue, contenant des informations comme l'acteur et le label.
   * @param {Object} [options={}] Options supplémentaires pour le jet de compétence. Options.withDialog
   * @returns {Promise<Object|null>} Le résultat du jet de compétence ou null si la boîte de dialogue a été annulée.
   *
   * @example
   * const dialogContext = {
   *   label: "Roll for Initiative",
   *   actor: someActor
   * };
   * const roll = await COSkillRoll.prompt(dialogContext);
   * if (roll) {
   *   console.log("Roll result:", roll.total);
   * }
   */
  static async prompt(dialogContext, options = {}) {
    const withDialog = options.withDialog ?? true
    let formula
    let rollContext

    if (withDialog) {
      const content = await foundry.applications.handlebars.renderTemplate(this.DIALOG_TEMPLATE, dialogContext)

      rollContext = await foundry.applications.api.DialogV2.wait({
        window: { title: dialogContext.title },
        position: { width: 800 },
        classes: this.ROLL_CSS,
        content,
        rejectClose: false,
        buttons: [
          {
            action: "ok",
            label: game.i18n.localize("CO.ui.submit"),
            icon: "fas fa-check",
            default: true,
            callback: (event, button, dialog) => {
              if (CONFIG.debug.co2?.rolls) console.debug(Utils.log(`COSkillRoll prompt - Callback`), event, button, dialog)
              const output = Array.from(button.form.elements).reduce((obj, input) => {
                if (input.name) obj[input.name] = input.value
                return obj
              }, {})
              // Si jet opposé coché, on remplace la difficulté par @oppose.{ability}
              const oppositeCheckbox = button.form.querySelector("#oppositeRoll")
              if (oppositeCheckbox?.checked) {
                output.difficulty = `@oppose.${output.oppositeAbility}`
              }
              if (CONFIG.debug.co2?.rolls) console.debug(Utils.log(`COSkillRoll prompt - Output`), output)
              // Récupère tous les éléments bonus-item checked pour l'afficher en chat message apres
              const checkedBonuses = dialog.element.querySelectorAll(".bonus-item.checked")
              const skillUsed = Array.from(checkedBonuses).map((item) => {
                const descriptions = item.querySelectorAll(".bonus-name")
                const name = descriptions[0]?.textContent.trim() || ""
                const description = descriptions[1]?.textContent.trim() || ""
                return {
                  name,
                  description,
                  value: parseInt(item.dataset.value),
                }
              })
              dialogContext.skillUsed = skillUsed
              /* 
                {
                    "rollMode": "publicroll",
                    "dice": "1d20",
                    "formula": "2d20kl+3",
                    "bonus": "+0",
                    "malus": "+0",
                    "totalSkillBonuses": "0",
                    "difficulty": "",
                    "critical": "20"
                }
              */
              return output
            },
          },
          {
            action: "cancel",
            label: game.i18n.localize("CO.ui.cancel"),
            icon: "fas fa-times",
            callback: () => false,
          },
        ],
        render: (event, dialog) => {
          const inputs = dialog.element.querySelectorAll(".bonus-item")
          if (inputs) {
            inputs.forEach((input) => {
              input.addEventListener("click", this._onToggleCheckSkillBonus.bind(this))
            })
          }
          // Toggle jet opposé / difficulté standard
          const oppositeCheck = dialog.element.querySelector("#oppositeRoll")
          if (oppositeCheck) {
            oppositeCheck.addEventListener("change", (event) => {
              const checked = event.target.checked
              const oppositeAbility = dialog.element.querySelector(".opposite-ability")
              const standardDifficulty = dialog.element.querySelector(".standard-difficulty")
              if (oppositeAbility) oppositeAbility.style.display = checked ? "" : "none"
              if (standardDifficulty) standardDifficulty.style.display = checked ? "none" : ""
            })
          }
          const radios = dialog.element.querySelectorAll('input[name="dice"]')
          radios.forEach((radio) => {
            radio.addEventListener("change", (event) => {
              event.preventDefault()
              event.stopPropagation()
              let newFormula
              switch (event.target.value) {
                case "standard":
                  newFormula = `1d20+${dialogContext.skillValue}`
                  break
                case "bonus":
                  newFormula = `2d20kh+${dialogContext.skillValue}`
                  break
                case "malus":
                  newFormula = `2d20kl+${dialogContext.skillValue}`
                  break
              }
              dialog.element.querySelector('input[name="formula"]').value = newFormula
            })
          })
        },
      })

      if (!rollContext) return
      rollContext.label = dialogContext.label
      if (CONFIG.debug.co2?.rolls) console.debug(Utils.log(`COSkillRoll - rollContext`), rollContext)

      formula = `${rollContext.formula}`
      if (parseInt(rollContext.bonus) > 0) formula += `+${parseInt(rollContext.bonus)}`
      if (parseInt(rollContext.malus) !== 0) formula += `-${parseInt(Math.abs(rollContext.malus))}`
      const totalSkillBonuses = parseInt(rollContext.totalSkillBonuses)
      if (totalSkillBonuses) formula += `${totalSkillBonuses > 0 ? "+" : ""}${totalSkillBonuses}`
    }
    // Pas de prompt
    else {
      let dice = dialogContext.dice // Valeurs possibles : standard, bonus, malus
      let diceFormula = "1d20"
      if (dice === "bonus") diceFormula = "2d20kh"
      else if (dice === "malus") diceFormula = "2d20kl"
      formula = `${diceFormula}+${parseInt(dialogContext.skillValue)}`
      if (parseInt(dialogContext.bonus) !== 0) formula += `+${parseInt(dialogContext.bonus)}`
      if (parseInt(dialogContext.malus) !== 0) formula += `-${parseInt(Math.abs(dialogContext.malus))}`
      const totalSkillBonuses = parseInt(dialogContext.totalSkillBonuses)
      if (totalSkillBonuses) formula += `${totalSkillBonuses > 0 ? "+" : ""}${totalSkillBonuses}`
    }

    formula = Utils.evaluateFormulaCustomValues(dialogContext.actor, formula)

    const roll = new this(formula, dialogContext.actor.getRollData())
    await roll.evaluate()

    const toolTip = await roll.getTooltip()
    roll.options = {
      actorId: dialogContext.actor.id,
      actorName: dialogContext.actor.name,
      rollMode: withDialog ? rollContext.rollMode : dialogContext.rollMode,
      flavor: dialogContext.flavor,
      bonus: withDialog ? rollContext.bonus : dialogContext.bonus,
      malus: withDialog ? rollContext.malus : dialogContext.malus,
      critical: withDialog ? rollContext.critical : dialogContext.critical,
      oppositeRoll: withDialog ? rollContext.difficulty?.includes("@oppose") : dialogContext.difficulty?.includes("@oppose"),
      oppositeTarget: dialogContext.targets?.length > 0 ? dialogContext.targets[0].uuid : null,
      targetInfos: dialogContext.targets?.map((t) => ({ name: t.name, img: t.token?.document?.texture?.src || t.actor?.img })) || [],
      oppositeValue: withDialog ? rollContext.difficulty : dialogContext.difficulty,
      hasLuckyPoints: withDialog ? rollContext.hasLuckyPoints === "true" : dialogContext.hasLuckyPoints,
      useDifficulty: dialogContext.useDifficulty,
      showDifficulty: dialogContext.showDifficulty,
      difficulty: withDialog ? rollContext.difficulty : dialogContext.difficulty,
      toolTip,
      skills: dialogContext.skills,
      skillUsed: dialogContext.skillUsed,
      ...options,
    }

    if (CONFIG.debug.co2?.rolls) console.debug(Utils.log(`COSkillRoll - roll`), roll)
    return roll
  }

  static _onToggleCheckSkillBonus(event) {
    let item = event.currentTarget.closest(".bonus-item")
    item.classList.toggle("checked")
    let total = this._calculateTotalSkillBonus(event)
    const form = event.currentTarget.closest("form")
    form.querySelector("#totalSkillBonuses").value = `${total >= 0 ? "+" : ""}${total}`
  }

  static _calculateTotalSkillBonus(event) {
    let parent = event.currentTarget.closest(".skill-bonuses")
    const skillBonuses = Array.from(parent.querySelectorAll(".bonus-item.checked"))
    let total = skillBonuses.reduce((acc, curr) => acc + parseInt(curr.dataset.value), 0)
    return total
  }

  async _prepareChatRenderContext({ flavor, isPrivate = false, ...options } = {}) {
    const rollResults = CORoll.analyseRollResult(this)
    // On peut utiliser un point de chance si on en a et que ce n'est pas déjà un critique
    // Si la difficulté est visible par tous, on n'affiche le bouton que sur un échec
    const displayDifficulty = game.settings.get("co2", "displayDifficulty")
    const canUseLuckyPoints =
      this.options.hasLuckyPoints && !rollResults.isCritical && (displayDifficulty === "gm" || ((rollResults.isFailure || rollResults.isTie) && !rollResults.isLuckyPointUseless))
    // Libellé de la caractéristique opposée (ex : "Constitution", "Attaque de contact")
    const oppositeAbilityId = this.options.oppositeValue?.startsWith("@oppose.") ? this.options.oppositeValue.replace("@oppose.", "") : null
    const COMBAT_STAT_MAP = { atc: "melee", atd: "ranged", atm: "magic" }
    const oppositeAbilityLabel = oppositeAbilityId
      ? game.i18n.localize(COMBAT_STAT_MAP[oppositeAbilityId] ? `CO.combat.long.${COMBAT_STAT_MAP[oppositeAbilityId]}` : `CO.abilities.long.${oppositeAbilityId}`)
      : null
    return {
      formula: isPrivate ? "???" : this.formula,
      flavor: this.options.flavor,
      user: game.user.id,
      tooltip: isPrivate ? "" : await this.getTooltip(),
      total: isPrivate ? "?" : Math.round(this.total * 100) / 100,
      actor: this.options.actor,
      actorName: this.options.actorName,
      speaker: ChatMessage.getSpeaker({ actor: this.options.actor, scene: canvas.scene }),
      useDifficulty: this.options.useDifficulty,
      showDifficulty: this.options.showDifficulty,
      oppositeRoll: this.options.oppositeRoll,
      oppositeTarget: this.options.oppositeTarget,
      targetInfos: this.options.targetInfos,
      oppositeValue: this.options.oppositeValue,
      oppositeAbilityLabel,
      difficulty: rollResults.difficulty,
      isCritical: rollResults.isCritical,
      isFumble: rollResults.isFumble,
      isSuccess: rollResults.isSuccess,
      isFailure: rollResults.isFailure,
      isTie: rollResults.isTie ?? false,
      hasLuckyPoints: this.options.hasLuckyPoints,
      canUseLuckyPoints,
      hasPendingConsequences: this.options.hasPendingConsequences || false,
      skills: this.options.skills,
      skillUsed: this.options.skillUsed,
      opposeResult: this.options.opposeResult,
      opposeTooltip: this.options.opposeTooltip,
      opposeSkillUsed: this.options.opposeSkillUsed,
      opposeFlavor: this.options.opposeFlavor,
      opposeActorName: this.options.opposeActorName,
      opposeActorId: this.options.opposeActorId,
      opposeHasLuckyPoints: this.options.opposeHasLuckyPoints,
      opposeCanUseLuckyPoints: this.options.opposeHasLuckyPoints && (!rollResults.isCritical || Boolean(this.options.opposeOutcome?.isCritical)),
    }
  }
}

export class COAttackRoll extends CORoll {
  static ROLL_TYPE = "attack"

  static DIALOG_TEMPLATE = "systems/co2/templates/dialogs/attack-roll-dialog.hbs"

  static ATTACK_CHAT_TEMPLATE = "systems/co2/templates/chat/attack-roll-card.hbs"

  static DAMAGE_CHAT_TEMPLATE = "systems/co2/templates/chat/damage-roll-card.hbs"

  static ROLL_CSS = ["co", "attack-roll"]

  get isAttack() {
    return this.options.type === "attack"
  }

  get isDamage() {
    return this.options.type === "damage"
  }

  /** @override  */
  async render({ flavor, template = this.constructor.CHAT_TEMPLATE, isPrivate = false } = {}) {
    if (this.isAttack) {
      return await super.render({ flavor, template: COAttackRoll.ATTACK_CHAT_TEMPLATE, isPrivate })
    } else if (this.isDamage) return await super.render({ flavor, template: COAttackRoll.DAMAGE_CHAT_TEMPLATE, isPrivate })
  }

  async _prepareChatRenderContext({ flavor, isPrivate = false, ...options } = {}) {
    if (this.isAttack) {
      return this._getAttackChatCardData(flavor, isPrivate)
    } else if (this.isDamage) {
      return this._getDamageChatCardData(flavor, isPrivate)
    }
  }

  static async prompt(dialogContext, options = {}) {
    const withDialog = options.withDialog ?? true
    // Le résultat est un jet d'attaque ou un jet d'attaque et un jet de dommages
    let rolls = []
    let rollContext

    if (withDialog) {
      const content = await foundry.applications.handlebars.renderTemplate(this.DIALOG_TEMPLATE, dialogContext)

      rollContext = await foundry.applications.api.DialogV2.wait({
        window: { title: dialogContext.title },
        position: { width: dialogContext.hasSkillBonuses ? 780 : 700 },
        classes: this.ROLL_CSS,
        content,
        rejectClose: false,
        buttons: [
          {
            action: "ok",
            label: game.i18n.localize("CO.ui.submit"),
            icon: "fas fa-check",
            default: true,
            callback: (event, button, dialog) => {
              if (CONFIG.debug.co2?.rolls) console.debug(Utils.log(`COAttackRoll prompt - Callback`), event, button, dialog)
              const output = Array.from(button.form.elements).reduce((obj, input) => {
                if (input.name) {
                  // Gestion spéciale pour les checkboxes multi-sélection (selectedStatuses)
                  if (input.type === "checkbox" && input.name === "selectedStatuses") {
                    if (!obj.selectedStatuses) obj.selectedStatuses = []
                    if (input.checked) obj.selectedStatuses.push(input.value)
                  } else if (input.type === "checkbox") {
                    obj[input.name] = input.checked
                  } else if (input.type === "radio") {
                    // Only store the value if this radio button is checked
                    if (input.checked) {
                      obj[input.name] = input.value
                    }
                  } else {
                    obj[input.name] = input.value
                  }
                }
                return obj
              }, {})
              if (CONFIG.debug.co2?.rolls) console.debug(Utils.log(`COAttackRoll prompt - Output`), output)
              /* Output exemple
                {
                    "rollMode": "publicroll",
                    "dice": "bonus",
                    "formulaAttack": "1d20 + 13",
                    "difficulty": "17",
                    "critical": "20",
                    "skillBonus": "0",
                    "skillMalus": "-3",
                    "formulaDamage": "(1d3+1)+1d4°",
                    "damageBonus": "0",
                    "damageMalus": "0",
                    "tempDamage": true,
                    "tactical": "violent",
                    "flavor": "Mains nues "
                }
              */
              return output
            },
          },
          {
            action: "cancel",
            label: game.i18n.localize("CO.ui.cancel"),
            icon: "fas fa-times",
            callback: () => false,
          },
        ],
        render: (event, dialog) => {
          const radios = dialog.element.querySelectorAll('input[name="dice"]')
          radios.forEach((radio) => {
            radio.addEventListener("change", (event) => {
              event.preventDefault()
              event.stopPropagation()
              let newFormula
              switch (event.target.value) {
                case "standard":
                  newFormula = `1d20+${dialogContext.initialSkillFormula}`
                  break
                case "bonus":
                  newFormula = `2d20kh+${dialogContext.initialSkillFormula}`
                  break
                case "malus":
                  newFormula = `2d20kl+${dialogContext.initialSkillFormula}`
                  break
              }
              dialog.element.querySelector('input[name="formulaAttack"]').value = newFormula
            })
          })
          // Options tactiques
          const radiosTactical = dialog.element.querySelectorAll('input[name="tactical"]')
          radiosTactical.forEach((radio) => {
            radio.addEventListener("change", (event) => {
              event.preventDefault()
              event.stopPropagation()
              let newBonus
              let newDamage
              let newMalus
              const baseDisplay = dialogContext.formulaDamageDisplay || dialogContext.formulaDamage
              switch (event.target.value) {
                case "none":
                  newBonus = `${dialogContext.skillBonus}`
                  newDamage = `${baseDisplay}`
                  newMalus = `${dialogContext.skillMalus}`
                  break
                case "confident":
                  newBonus = `${dialogContext.skillBonus + 5}`
                  newDamage = `(${baseDisplay})/2`
                  newMalus = `${dialogContext.skillMalus}`
                  break
                case "precise":
                  newBonus = `${dialogContext.skillBonus}`
                  newDamage = `(${baseDisplay})+1d4°`
                  newMalus = `${dialogContext.skillMalus - 3}`
                  break
                case "violent":
                  newBonus = `${dialogContext.skillBonus}`
                  newDamage = `(${baseDisplay})+2d4°`
                  newMalus = `${dialogContext.skillMalus - 7}`
                  break
              }
              const skillBonusElement = dialog.element.querySelector('input[name="skillBonus"]')
              if (skillBonusElement) {
                skillBonusElement.value = newBonus
              }
              const skillMalusElement = dialog.element.querySelector('input[name="skillMalus"]')
              if (skillMalusElement) {
                skillMalusElement.value = newMalus
              }
              const formulaDamageElement = dialog.element.querySelector('input[name="formulaDamage"]')
              if (formulaDamageElement) {
                formulaDamageElement.value = newDamage
              }
            })
          })
          // Skill bonuses (pour les attaques basées sur une caractéristique)
          const bonusItems = dialog.element.querySelectorAll(".bonus-item")
          if (bonusItems.length > 0) {
            bonusItems.forEach((input) => {
              input.addEventListener("click", (event) => {
                const item = event.currentTarget.closest(".bonus-item")
                item.classList.toggle("checked")
                const parent = event.currentTarget.closest(".skill-bonuses")
                const checkedBonuses = Array.from(parent.querySelectorAll(".bonus-item.checked"))
                const total = checkedBonuses.reduce((acc, curr) => acc + parseInt(curr.dataset.value), 0)
                dialog.element.querySelector("#totalSkillBonuses").value = `${total >= 0 ? "+" : ""}${total}`
              })
            })
          }
          // Dommages temporaires
          const tempDamageCb = dialog.element.querySelector('input[name="tempDamage"]')
          const radioButtons = dialog.element.querySelectorAll('input[type="radio"]')
          if (tempDamageCb && radioButtons.length > 0) {
            tempDamageCb.addEventListener("click", this._onCheckTempDamage.bind(this))
          }
        },
      })

      if (!rollContext) return

      rollContext.flavor = dialogContext.flavor
      if (CONFIG.debug.co2?.rolls) console.debug(Utils.log(`COAttackRoll - rollContext`), rollContext)
    }

    if (dialogContext.type === "attack") {
      let formulaStr = withDialog
        ? `${rollContext.formulaAttack}+${rollContext.skillBonus}+${rollContext.skillMalus}`
        : `${dialogContext.formulaAttack}+${dialogContext.skillBonus}+${dialogContext.skillMalus}`
      const totalSkillBonuses = parseInt(withDialog ? rollContext.totalSkillBonuses : dialogContext.totalSkillBonuses) || 0
      if (totalSkillBonuses) formulaStr += `${totalSkillBonuses > 0 ? "+" : ""}${totalSkillBonuses}`
      const formula = Utils.evaluateFormulaCustomValues(dialogContext.actor, formulaStr)

      const roll = new this(formula, dialogContext.actor.getRollData())
      await roll.evaluate()
      const tooltip = await roll.getTooltip()
      roll.options = {
        actorId: dialogContext.actor.id,
        rollMode: withDialog ? rollContext.rollMode : dialogContext.rollMode,
        type: "attack",
        itemName: dialogContext.itemName,
        itemImg: dialogContext.itemImg,
        itemUuid: dialogContext.itemUuid,
        itemId: dialogContext.itemId,
        actionName: dialogContext.actionName,
        actionType: dialogContext.actionType,
        flavor: dialogContext.flavor,
        dice: withDialog ? rollContext.dice : dialogContext.dice,
        formulaAttack: withDialog ? rollContext.formulaAttack : dialogContext.formulaAttack,
        skillBonus: withDialog ? rollContext.skillBonus : dialogContext.skillBonus,
        skillMalus: withDialog ? rollContext.skillMalus : dialogContext.skillMalus,
        formulaDamage: withDialog ? rollContext.formulaDamage : dialogContext.formulaDamage,
        damageBonus: withDialog ? rollContext.damageBonus : dialogContext.damageBonus,
        damageMalus: withDialog ? rollContext.damageMalus : dialogContext.damageMalus,
        critical: withDialog ? rollContext.critical : dialogContext.critical,
        oppositeRoll: withDialog ? rollContext.difficulty?.includes("@oppose") : dialogContext.oppositeRoll.includes("@oppose"),
        oppositeTarget: dialogContext.targets?.length > 0 ? dialogContext.targets[0].uuid : null,
        oppositeValue: withDialog ? rollContext.difficulty : dialogContext.difficulty,
        hasLuckyPoints: dialogContext.hasLuckyPoints,
        useDifficulty: dialogContext.useDifficulty,
        showDifficulty: dialogContext.showDifficulty,
        difficulty: withDialog ? rollContext.difficulty : dialogContext.difficulty,
        tooltip,
        tempDamage: withDialog ? rollContext.tempDamage : dialogContext.tempDamage,
        tactical: withDialog ? rollContext.tactical : dialogContext.tactical,
        opposeResult: dialogContext.opposeResult,
        opposeTooltip: dialogContext.opposeTooltip,
        hasAttackSuccessThreshold: dialogContext.hasAttackSuccessThreshold,
        attackSuccessThreshold: dialogContext.attackSuccessThreshold,
        selectedStatuses: withDialog ? rollContext.selectedStatuses : undefined,
        formulaAttackTooltip: dialogContext.formulaAttackTooltip || "",
        formulaDamageTooltip: dialogContext.formulaDamageTooltip || "",
        ...options,
      }

      rolls.push(roll)

      // Si l'option Jet combiné est activée, on lance le jet de dommages immédiatement
      // Jet de dommages enregistré si la formule de dommages n'est pas vide ou égale à 0
      const evalResult = await this._evaluateDamagePartsRoll(dialogContext, withDialog ? rollContext : dialogContext, { allowEmpty: true })
      if (evalResult) {
        const { damageRoll, damageRollTooltip, damageFormula, formulaDamageTooltip, damageParts, spellCritTotal } = evalResult
        // Pas d'itemUuid ni d'itemId ici : la carte d'attaque porte déjà l'identité de l'objet.
        // Les dupliquer ferait jouer deux fois les animations des modules qui repèrent l'objet dans la carte de chat.
        damageRoll.options = {
          actorId: dialogContext.actor.id,
          rollMode: rolls[0].options.rollMode,
          type: "damage",
          flavor: dialogContext.flavor,
          itemName: dialogContext.itemName,
          itemImg: dialogContext.itemImg,
          actionName: dialogContext.actionName,
          actionType: dialogContext.actionType,
          tooltip: damageRollTooltip,
          formulaDamage: damageFormula,
          formulaDamageTooltip: formulaDamageTooltip || dialogContext.formulaDamageTooltip || "",
          tempDamage: withDialog ? rollContext.tempDamage : dialogContext.tempDamage,
          damageParts,
          spellCritTotal,
          isOpposedOrAuto: dialogContext.isOpposedOrAuto ?? false,
          ...options,
        }
        rolls.push(damageRoll)
      }
    } else if (dialogContext.type === "damage") {
      const evalResult = await this._evaluateDamagePartsRoll(dialogContext, withDialog ? rollContext : dialogContext, { allowEmpty: false })
      const { damageRoll, damageRollTooltip, damageFormula, formulaDamageTooltip, damageParts, spellCritTotal } = evalResult
      damageRoll.options = {
        actorId: dialogContext.actor.id,
        rollMode: withDialog ? rollContext.rollMode : dialogContext.rollMode,
        type: dialogContext.type,
        flavor: dialogContext.flavor,
        itemName: dialogContext.itemName,
        itemImg: dialogContext.itemImg,
        itemUuid: dialogContext.itemUuid,
        itemId: dialogContext.itemId,
        actionName: dialogContext.actionName,
        actionType: dialogContext.actionType,
        tooltip: damageRollTooltip,
        formulaDamage: damageFormula,
        formulaDamageTooltip: formulaDamageTooltip || dialogContext.formulaDamageTooltip || "",
        tempDamage: withDialog ? rollContext.tempDamage : dialogContext.tempDamage,
        damageParts,
        spellCritTotal,
        isOpposedOrAuto: dialogContext.isOpposedOrAuto ?? false,
        ...options,
      }
      rolls.push(damageRoll)
    }

    if (CONFIG.debug.co2?.rolls) console.debug(Utils.log(`COAttackRoll - rolls`), rolls)
    return rolls
  }

  /**
   * Construit la description native Foundry (`term.options.flavor`) d'une composante de dommages.
   *
   * @param {{ damageType?: string, label?: string }} part Composante évaluée.
   * @param {string} [itemName=""] Nom de l'item principal pour éviter la redondance.
   * @returns {string}
   */
  static _formatPartFlavor(part, itemName = "") {
    const typeLabel = part.damageType && SYSTEM.DAMAGE_TYPES[part.damageType] ? game.i18n.localize(SYSTEM.DAMAGE_TYPES[part.damageType].label) : part.damageType || ""
    const sourceLabel = part.label && part.label !== itemName ? part.label : ""
    if (sourceLabel && typeLabel) return `${typeLabel} (${sourceLabel})`
    return typeLabel || sourceLabel || ""
  }

  /**
   * Évalue le jet de dommages en conservant chaque composante typée (`damageParts`),
   * en isolant les dés bonus tactiques (`precise` / `violent`) et en préparant l'éventuel `+1d4°` critique de sort.
   *
   * @param {object} dialogContext
   * @param {object} rawContext
   * @param {object} [opts={}]
   * @param {boolean} [opts.allowEmpty=true]
   * @returns {Promise<{ damageRoll: COAttackRoll, damageRollTooltip: string, damageFormula: string, formulaDamageTooltip: string, damageParts: Array, spellCritTotal: number }|null>}
   */
  static async _evaluateDamagePartsRoll(dialogContext, rawContext, { allowEmpty = true } = {}) {
    const tactical = rawContext.tactical ?? dialogContext.tactical
    const baseDisplay = dialogContext.formulaDamageDisplay || dialogContext.formulaDamage || ""
    let expectedDisplay = baseDisplay
    if (tactical === "confident") expectedDisplay = `(${baseDisplay})/2`
    else if (tactical === "precise") expectedDisplay = `(${baseDisplay})+1d4°`
    else if (tactical === "violent") expectedDisplay = `(${baseDisplay})+2d4°`

    const hasFormulaInput = rawContext.formulaDamage !== undefined && rawContext.formulaDamage !== null
    const rawTrimmed = hasFormulaInput ? String(rawContext.formulaDamage).trim() : ""
    const isUnmodifiedDisplay = !hasFormulaInput || rawTrimmed === expectedDisplay.trim() || rawTrimmed === String(dialogContext.formulaDamage ?? "").trim()

    let formulaDamage = isUnmodifiedDisplay ? dialogContext.formulaDamage : rawTrimmed
    let tacticalDie = null
    let halvePrimary = false
    let includeExtraParts = isUnmodifiedDisplay

    if (isUnmodifiedDisplay) {
      if (tactical === "confident" && formulaDamage) {
        halvePrimary = true
      } else if (tactical === "precise" || tactical === "violent") {
        tacticalDie = tactical === "precise" ? "1d4°" : "2d4°"
      }
    } else if (tactical === "confident") {
      const match = String(formulaDamage ?? "").match(/^\((.*)\)\s*\/\s*2$/)
      if (match) {
        formulaDamage = match[1]
        halvePrimary = true
      }
    } else if (tactical === "precise" || tactical === "violent") {
      const expectedDie = tactical === "precise" ? "1d4°" : "2d4°"
      const match = String(formulaDamage ?? "").match(/^\((.*)\)\s*\+\s*([12]d4°)$/i)
      if (match && match[2].toLowerCase() === expectedDie.toLowerCase()) {
        formulaDamage = match[1]
        tacticalDie = expectedDie
      }
    }

    const partsToRoll = []
    let primaryFormulaRaw = COAttackRoll._buildDamageFormula({
      formulaDamage,
      damageBonus: rawContext.damageBonus,
      damageMalus: rawContext.damageMalus,
    })
    if (primaryFormulaRaw && (halvePrimary || (isUnmodifiedDisplay && tactical === "confident"))) {
      primaryFormulaRaw = `(${primaryFormulaRaw})/2`
    }
    let hasPrimaryPart = false
    if (primaryFormulaRaw) {
      const evalPrimary = Utils.evaluateFormulaCustomValues(dialogContext.actor, primaryFormulaRaw)
      if (evalPrimary && Roll.validate(evalPrimary)) {
        hasPrimaryPart = true
        partsToRoll.push({
          label: dialogContext.itemName || dialogContext.flavor || "",
          rawFormula: dialogContext.formulaDamageTooltip || formulaDamage,
          formula: evalPrimary,
          damageType: dialogContext.primaryDamageType ?? "",
          qualities: dialogContext.primaryDamageQualities ?? [],
          isBonusDice: false,
        })
      }
    }

    if (includeExtraParts) {
      for (const extra of dialogContext.extraDamageParts ?? []) {
        // Attaque assurée : la moitié porte sur tous les dommages, dés bonus compris. L'arrondi se fait une seule fois, sur le total
        const rawExtraFormula = String(extra.formula ?? "").trim()
        const extraFormula = tactical === "confident" && rawExtraFormula && rawExtraFormula !== "0" ? `(${rawExtraFormula})/2` : rawExtraFormula
        const evalExtra = Utils.evaluateFormulaCustomValues(dialogContext.actor, extraFormula)
        if (evalExtra && evalExtra !== "0" && Roll.validate(evalExtra)) {
          partsToRoll.push({
            label: extra.label || dialogContext.itemName || "",
            rawFormula: extra.rawFormula || extra.formula,
            formula: evalExtra,
            damageType: extra.damageType ?? "",
            qualities: extra.qualities ?? [],
            isBonusDice: Boolean(extra.isBonusDice),
          })
        }
      }
    }

    // Pas de dé tactique pour une action qui n'inflige aucun dommage
    if (tacticalDie && partsToRoll.length > 0) {
      const evalTactical = Utils.evaluateFormulaCustomValues(dialogContext.actor, tacticalDie)
      if (evalTactical && Roll.validate(evalTactical)) {
        const tacticalPart = {
          label: game.i18n.localize(tactical === "precise" ? "CO.ui.tactiquePrecise" : "CO.ui.tactiqueViolente"),
          rawFormula: tacticalDie,
          formula: evalTactical,
          damageType: dialogContext.primaryDamageType ?? "",
          qualities: dialogContext.primaryDamageQualities ?? [],
          isBonusDice: true,
        }
        partsToRoll.splice(hasPrimaryPart ? 1 : 0, 0, tacticalPart)
      }
    }

    if (partsToRoll.length === 0) {
      if (allowEmpty) return null
      partsToRoll.push({
        label: dialogContext.itemName || "",
        rawFormula: "0",
        formula: "0",
        damageType: dialogContext.primaryDamageType ?? "",
        qualities: dialogContext.primaryDamageQualities ?? [],
        isBonusDice: false,
      })
    }

    const partRolls = []
    const evaluatedParts = []
    const tooltipGroups = new Map()
    const extraTooltipLines = []
    for (const [idx, part] of partsToRoll.entries()) {
      const partRoll = new this(part.formula, dialogContext.actor.getRollData())
      await partRoll.evaluate()
      const partFlavor = this._formatPartFlavor(part, dialogContext.itemName)
      if (partFlavor) {
        for (const die of partRoll.dice) {
          if (!die.options.flavor) die.options.flavor = partFlavor
        }
      }

      const typeLabel = part.damageType && SYSTEM.DAMAGE_TYPES[part.damageType] ? game.i18n.localize(SYSTEM.DAMAGE_TYPES[part.damageType].label) : part.damageType || ""
      const source = part.label || dialogContext.itemName || game.i18n.localize("CO.ui.dmg")
      if (!tooltipGroups.has(source)) tooltipGroups.set(source, [])
      tooltipGroups.get(source).push({ typeLabel, formula: part.rawFormula || part.formula })

      if (idx === 0 && hasPrimaryPart) {
        if (dialogContext.fixedDamageModifiersTooltip) {
          for (const line of String(dialogContext.fixedDamageModifiersTooltip).split(/<br\s*\/?>/i)) {
            const trimmed = line.trim()
            if (trimmed) extraTooltipLines.push(trimmed)
          }
        }
        if (Number(rawContext.damageBonus) > 0) {
          extraTooltipLines.push(`${game.i18n.localize("CO.label.long.bonus")} : +${rawContext.damageBonus}`)
        }
        if (Number(rawContext.damageMalus) !== 0) {
          extraTooltipLines.push(`${game.i18n.localize("CO.label.long.malus")} : ${rawContext.damageMalus}`)
        }
      }

      partRolls.push(partRoll)
      evaluatedParts.push({
        ...part,
        total: partRoll.total,
      })
    }
    const roundedTotals = roundPartTotals(evaluatedParts.map((part) => part.total))
    evaluatedParts.forEach((part, idx) => (part.total = roundedTotals[idx]))

    const tooltipLines = []
    for (const [source, entries] of tooltipGroups.entries()) {
      if (entries.length > 1) {
        tooltipLines.push(`${source} :`)
        for (const { typeLabel, formula } of entries) {
          tooltipLines.push(typeLabel ? `${typeLabel} : ${formula}` : `${formula}`)
        }
      } else {
        const { typeLabel, formula } = entries[0]
        tooltipLines.push(`${source}${typeLabel ? ` (${typeLabel})` : ""} : ${formula}`)
      }
    }
    tooltipLines.push(...extraTooltipLines)

    let damageRoll
    if (partRolls.length === 1) {
      damageRoll = partRolls[0]
    } else {
      const { OperatorTerm } = foundry.dice.terms
      const combinedTerms = []
      partRolls.forEach((pr, idx) => {
        if (idx > 0) combinedTerms.push(new OperatorTerm({ operator: "+" }))
        combinedTerms.push(...pr.terms)
      })
      damageRoll = this.fromTerms(combinedTerms)
    }

    let spellCritTotal = 0
    const isSpell = dialogContext.actionType === SYSTEM.ACTION_TYPES.spell.id || dialogContext.actionType === SYSTEM.ACTION_TYPES.magical.id
    if (game.system.CONST.rules.cof2Critical && isSpell && !dialogContext.isOpposedOrAuto) {
      const critFormula = Utils.evaluateFormulaCustomValues(dialogContext.actor, "1d4°")
      if (critFormula && Roll.validate(critFormula)) {
        const spellCritRoll = new this(critFormula, dialogContext.actor.getRollData())
        await spellCritRoll.evaluate()
        spellCritTotal = spellCritRoll.total
      }
    }

    return {
      damageRoll,
      damageRollTooltip: await damageRoll.getTooltip(),
      damageFormula: damageRoll.formula,
      formulaDamageTooltip: tooltipLines.join("<br />"),
      damageParts: normalizeDamageParts({ parts: evaluatedParts }),
      spellCritTotal,
    }
  }

  /**
   * Builds the raw damage formula by appending the dialog bonus and malus to the base damage formula.
   * The bonus is always a positive number and the malus a negative one : both are appended with an explicit sign
   * so that the resulting formula stays valid whatever the values.
   *
   * @param {Object} context The roll context, either the dialog output or the initial context
   * @param {string} context.formulaDamage The base damage formula, may contain custom values such as `@for`
   * @param {string|number} context.damageBonus The damage bonus entered in the dialog
   * @param {string|number} context.damageMalus The damage malus entered in the dialog
   * @returns {string} The damage formula, empty string if there is nothing to roll
   */
  static _buildDamageFormula({ formulaDamage, damageBonus, damageMalus } = {}) {
    const base = formulaDamage !== undefined && formulaDamage !== null && String(formulaDamage) !== "" && String(formulaDamage) !== "0" ? String(formulaDamage) : ""
    const bonus = Number(damageBonus) || 0
    const malus = Number(damageMalus) || 0
    if (!base && !bonus && !malus) return ""

    let formula = base || "0"
    if (bonus) formula += `${bonus > 0 ? " + " : " - "}${Math.abs(bonus)}`
    if (malus) formula += `${malus > 0 ? " + " : " - "}${Math.abs(malus)}`
    return formula
  }

  /**
   * Generates chat card data for an attack roll.
   *
   * @param {string} flavor The flavor text to display with the roll
   * @param {boolean} isPrivate Whether the roll should be displayed as private (hiding formula and results)
   * {Object} Chat card data object
   * @private
   */
  _getAttackChatCardData(flavor, isPrivate) {
    const rollResults = CORoll.analyseRollResult(this, this.options.hasAttackSuccessThreshold, this.options.attackSuccessThreshold)
    if (CONFIG.debug.co2?.chat) console.debug(Utils.log(`COAttackRoll - _getAttackChatCardData options`), this.options)
    const oppositeAbilityId = this.options.difficulty?.startsWith("@oppose.") ? this.options.difficulty.replace("@oppose.", "") : null
    const COMBAT_STAT_MAP = { atc: "melee", atd: "ranged", atm: "magic" }
    const oppositeAbilityLabel = oppositeAbilityId
      ? game.i18n.localize(COMBAT_STAT_MAP[oppositeAbilityId] ? `CO.combat.long.${COMBAT_STAT_MAP[oppositeAbilityId]}` : `CO.abilities.long.${oppositeAbilityId}`)
      : null

    // Gestion des dés bonus/malus
    const hasDice = this.options.dice === "bonus" || this.options.dice === "malus"
    // Libellé du dé
    let diceType = ""
    if (hasDice) {
      switch (this.options.dice) {
        case "bonus":
          diceType = game.i18n.localize("CO.ui.rollBonus")
          break
        case "malus":
          diceType = game.i18n.localize("CO.ui.rollMalus")
          break
      }
    }

    // Option tactique
    const hasTactical = this.options.tactical !== "none"
    // Libellé de l'option tactique
    let tactical = ""
    if (hasTactical) {
      switch (this.options.tactical) {
        case "confident":
          tactical = game.i18n.localize("CO.ui.tactiqueAssuree")
          break
        case "precise":
          tactical = game.i18n.localize("CO.ui.tactiquePrecise")
          break
        case "violent":
          tactical = game.i18n.localize("CO.ui.tactiqueViolente")
          break
      }
    }

    // Affichage de la difficulté
    const displayDifficulty = game.settings.get("co2", "displayDifficulty")
    const viewerCanSeeDifficulty = displayDifficulty === "all" || (displayDifficulty === "gm" && game.user.isGM)
    const showDifficulty = !!this.options.useDifficulty && viewerCanSeeDifficulty

    // On peut utiliser un point de chance si on en a et que ce n'est pas déjà un critique
    // Si la difficulté est visible par tous, on n'affiche le bouton que sur un échec (global ou par cible)
    // Un point de chance ne peut rien contre une réussite critique du seul défenseur, mais peut départager deux critiques
    const anyTargetFailure = this.options.targetResults?.some((tr) => (tr.isFailure || tr.isTie) && (!tr.opposeIsCritical || rollResults.isCritical)) ?? false
    const globalFailure = (rollResults.isFailure || rollResults.isTie) && !rollResults.isLuckyPointUseless
    const canUseLuckyPoints = this.options.hasLuckyPoints && (anyTargetFailure || (!rollResults.isCritical && (displayDifficulty === "gm" || globalFailure)))

    return {
      formula: isPrivate ? "???" : this.formula,
      flavor: `${this.options.flavor}`,
      itemName: this.options.itemName || this.options.flavor,
      itemImg: this.options.itemImg || null,
      itemUuid: this.options.itemUuid || null,
      itemId: this.options.itemId || null,
      actionName: this.options.actionName || "",
      user: game.user.id,
      tooltip: isPrivate ? "" : this.options.tooltip,
      total: isPrivate ? "?" : Math.ceil(this.total),
      type: this.options.type,
      actorId: this.options.actorId,
      speaker: ChatMessage.getSpeaker({ actor: this.options.actorId, scene: canvas.scene }),
      hasDice,
      diceType,
      useDifficulty: this.options.useDifficulty,
      showDifficulty,
      oppositeRoll: this.options.oppositeRoll,
      oppositeTarget: this.options.oppositeTarget,
      oppositeValue: this.options.difficulty,
      oppositeAbilityLabel,
      hasLuckyPoints: this.options.hasLuckyPoints,
      canUseLuckyPoints,
      difficulty: rollResults.difficulty,
      isCritical: rollResults.isCritical,
      isFumble: rollResults.isFumble,
      isSuccess: rollResults.isSuccess,
      isFailure: rollResults.isFailure,
      isTie: rollResults.isTie ?? false,
      tempDamage: this.options.tempDamage,
      hasTactical,
      tactical,
      opposeResult: this.options.opposeResult,
      opposeTooltip: this.options.opposeTooltip,
      opposeHasLuckyPoints: this.options.opposeHasLuckyPoints ?? false,
      opposeActorId: this.options.opposeActorId ?? null,
      formulaAttackTooltip: isPrivate ? "" : this.options.formulaAttackTooltip || "",
      formulaDamageTooltip: isPrivate ? "" : this.options.formulaDamageTooltip || "",
      targetResults: this.options.targetResults ?? [],
      hasTargetResults: (this.options.targetResults?.length ?? 0) > 0,
    }
  }

  /**
   * Generates chat card data for a damage roll.
   *
   * @param {string} flavor The flavor text to display with the roll
   * @param {boolean} isPrivate Whether the roll should be displayed as private (hiding formula and results)
   * {Object} Chat card data object
   * @private
   */
  _getDamageChatCardData(flavor, isPrivate) {
    if (CONFIG.debug.co2?.chat) console.debug(Utils.log(`COAttackRoll - _getDamageChatCardData options`), this.options)

    const rawParts = (this.options.damageParts ?? []).filter((p) => p.damageType || (p.qualities && p.qualities.length > 0) || p.isBonusDice)
    const commonQualities = rawParts.length > 0 ? (rawParts[0].qualities ?? []).filter((q) => rawParts.every((p) => (p.qualities ?? []).includes(q))) : []
    const commonSet = new Set(commonQualities)
    const formatQualityList = (list) => list.map((q) => (SYSTEM.DAMAGE_QUALITIES[q] ? game.i18n.localize(SYSTEM.DAMAGE_QUALITIES[q].label) : q)).join(" · ")
    const attackQualitiesLabel = formatQualityList(commonQualities)

    const formattedParts = rawParts.map((p) => ({
      ...p,
      typeLabel: p.damageType && SYSTEM.DAMAGE_TYPES[p.damageType] ? game.i18n.localize(SYSTEM.DAMAGE_TYPES[p.damageType].label) : p.damageType,
      typeIcon: p.damageType && SYSTEM.DAMAGE_TYPES[p.damageType] ? SYSTEM.DAMAGE_TYPES[p.damageType].icon : "",
      qualitiesLabel: formatQualityList((p.qualities ?? []).filter((q) => !commonSet.has(q))),
    }))

    return {
      formula: isPrivate ? "???" : this.formula,
      flavor: `${this.options.flavor}`,
      itemName: this.options.itemName || this.options.flavor,
      itemImg: this.options.itemImg || null,
      itemUuid: this.options.itemUuid || null,
      itemId: this.options.itemId || null,
      actionName: this.options.actionName || "",
      actionType: this.options.actionType || "",
      user: game.user.id,
      tooltip: isPrivate ? "" : this.options.tooltip,
      total: isPrivate ? "?" : Math.ceil(this.total),
      type: this.options.type,
      actorId: this.options.actorId,
      speaker: ChatMessage.getSpeaker({ actor: this.options.actorId, scene: canvas.scene }),
      tempDamage: this.options.tempDamage,
      // Les dommages temporaires sont une règle propre à COF2 : la case n'est proposée que si un module l'active
      showTempDamage: game.system.CONST.rules.tempDamage,
      cof2Critical: Boolean(game.system.CONST.rules.cof2Critical),
      damageParts: isPrivate ? [] : formattedParts,
      attackQualitiesLabel: isPrivate ? "" : attackQualitiesLabel,
      spellCritTotal: isPrivate ? 0 : (this.options.spellCritTotal ?? 0),
      isOpposedOrAuto: Boolean(this.options.isOpposedOrAuto),
      formulaDamageTooltip: isPrivate ? "" : this.options.formulaDamageTooltip || "",
      targetResults: this.options.targetResults ?? [],
      hasTargetResults: (this.options.targetResults?.length ?? 0) > 0,
    }
  }

  /**
   * Evènement déclenché lorsque l'on coche/décoche la case à cocher Dommages temporaires
   * Si on coche alors que l'arme ne propose pas l'option de dégat temporaire on met le Dé en dé malus
   * Par contre on ne peux pas faire l'inverse car si le dé était déjà un dé malus avant on lui donnerais un dé standard
   * à la place ce qui n'est pas souhaitable
   * @param {*} event évènement déclenché par le click
   * @param {*} dialogContext Context de la fenetre avec son ensemble d'éléments
   */
  static _onCheckTempDamage(event, dialogContext) {
    let checked = event.target.checked
    let canBeTempDamage = event.target.dataset.canbetempdamage
    if (checked === true && canBeTempDamage === "false") {
      const form = event.target.closest("form")
      let radio = form.querySelector("#diceMalus")
      radio.checked = true
      // Créer et déclencher un événement change
      const changeEvent = new Event("change", {
        bubbles: true, // Permet à l'événement de remonter dans le DOM
        cancelable: true,
      })

      radio.dispatchEvent(changeEvent)
    }
  }
}

export class COHealRoll extends CORoll {
  static ROLL_TYPE = "heal"

  static CHAT_TEMPLATE = "systems/co2/templates/chat/heal-card.hbs"

  static ROLL_CSS = ["co", "heal-roll"]

  /**
   * Prepares the context object for rendering a chat message for this roll.
   *
   * @param {Object} [options={}] Options for preparing the chat render context
   * @param {string} [options.flavor] Flavor text for the chat message
   * @param {boolean} [options.isPrivate=false] Whether the roll details should be hidden (showing "???" instead)
   * @param {Object} options.message Message object containing additional properties
   * @param {string} options.message.flavor Flavor text from the message
   * @returns {Promise<Object>} The chat render context object containing:
   *   - actor: The actor associated with this roll
   *   - speaker: The chat speaker object for this roll
   *   - formula: The roll formula (or "???" if private)
   *   - flavor: The flavor text for the message
   *   - user: The current user's ID
   *   - tooltip: The roll tooltip HTML (or empty string if private)
   *   - total: The rounded total result (or "?" if private)
   * @private
   */
  async _prepareChatRenderContext({ flavor, isPrivate = false, ...options } = {}) {
    const message = options.message || {}
    const messageSystem = message?.system || {}
    return {
      speaker: ChatMessage.getSpeaker(message.speaker),
      formula: isPrivate ? "???" : this.formula,
      flavor: message.flavor ? message.flavor : messageSystem.label,
      user: game.user.id,
      tooltip: isPrivate ? "" : await this.getTooltip(),
      total: isPrivate ? "?" : Math.round(this.total * 100) / 100,
    }
  }
}
