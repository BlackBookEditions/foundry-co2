import { CORoll } from "../documents/roll.mjs"
import { Resolver } from "../models/schemas/resolver.mjs"
import Utils from "./utils.mjs"
import { buildOpposedFormula, recomputeOpposedTarget } from "./opposed-outcome.mjs"
import { NO_CRITICAL } from "./maneuvers.mjs"

/** Dés proposés dans la fenêtre du jet opposé */
const DICES = [
  { id: "malus", formula: "2d20kl", label: "CO.ui.rollMalus" },
  { id: "standard", formula: "1d20", label: "CO.ui.rollStandard" },
  { id: "bonus", formula: "2d20kh", label: "CO.ui.rollBonus" },
]

export default class OpposedRollHandler {
  /**
   * Résout un jet opposé contre un acteur cible.
   * @param {object} params
   * @param {string} params.oppositeValue La formule d'opposition (ex: "@oppose.int")
   * @param {Actor} params.targetActor L'acteur qui fait le jet opposé
   * @param {Roll} params.attackerRoll Le jet de l'attaquant (pour déterminer la difficulté)
   * @param {boolean} [params.withDialog=true] Demander le dé et un bonus ou malus avant un jet de score d'attaque
   * @returns {Promise<object|null>} Le résultat du jet opposé, ou null si annulé
   */
  static async resolveOpposedRoll({ oppositeValue, targetActor, attackerRoll, withDialog = true }) {
    const abilityId = oppositeValue?.startsWith("@oppose.") ? oppositeValue.replace("@oppose.", "") : null
    const isSkillRoll = abilityId && Object.keys(SYSTEM.ABILITIES).includes(abilityId)

    let roll
    let resultAnalysis
    let resultStr
    let tooltipStr
    let skillUsed = null
    let flavor = null
    // Défense partielle ou totale de la cible. Opposer la DEF elle-même ne l'ajoute pas : elle la contient déjà.
    const stanceBonus = abilityId === "def" ? 0 : targetActor.opposedDefenseBonus

    if (isSkillRoll) {
      const targetRollSkill = await targetActor.rollSkill(abilityId, { difficulty: attackerRoll.total, bonus: stanceBonus, showResult: false, showOppositeRoll: false })
      if (!targetRollSkill) return null
      roll = targetRollSkill.roll
      resultAnalysis = CORoll.analyseRollResult(roll)
      resultStr = roll.result
      tooltipStr = await roll.getTooltip()
      skillUsed = roll.options.skillUsed
      flavor = roll.options.flavor
    } else {
      let value = Utils.evaluateOppositeFormula(oppositeValue, targetActor)

      let dice = "1d20"
      let label = "CO.ui.oppositeRoll"
      let critical = SYSTEM.BASE_CRITICAL
      if (abilityId) {
        const attackType = Utils.getAttackTypeFromFormula("@" + abilityId)
        if (attackType) {
          critical = targetActor.system.combat.crit?.value ?? critical
          dice = targetActor.getAttackDice(attackType).formula
          value = targetActor.getAttackScore(attackType)
          label = `CO.combat.long.${attackType === SYSTEM.ACTION_TYPES.magical.id ? "magic" : attackType}`
        }
      }
      // Manœuvre de combat : pas de réussite critique, pour la cible non plus
      if (attackerRoll.options?.noCritical) critical = NO_CRITICAL
      let modifier = 0
      if (withDialog) {
        const choice = await this.#promptOpposedRoll({ targetActor, label, dice, score: value ?? 0, stanceBonus })
        if (!choice) return null
        ;({ dice, modifier } = choice)
      }
      const formula = buildOpposedFormula(dice, [value, stanceBonus, modifier])
      roll = await new Roll(formula, {}, { critical }).roll()
      resultAnalysis = CORoll.analyseRollResult(roll)
      resultStr = roll.result
      tooltipStr = await roll.getTooltip()
    }

    return {
      roll,
      total: roll.total,
      resultAnalysis,
      resultStr,
      tooltipStr,
      skillUsed,
      flavor,
      actorName: targetActor.name,
      actorId: targetActor.id,
      hasLuckyPoints: targetActor.hasLuckyPoints,
    }
  }

  /**
   * Demande le dé et un bonus ou malus avant le jet de la cible.
   * @param {object} params
   * @param {COActor} params.targetActor
   * @param {string} params.label Clé de traduction de la valeur opposée
   * @param {string} params.dice Dé prévu par l'état de la cible, présélectionné
   * @param {number} params.score Valeur opposée
   * @param {number} params.stanceBonus Bonus de la posture défensive
   * @returns {Promise<{ dice: string, modifier: number }|null>} null si la fenêtre est fermée sans lancer
   */
  static async #promptOpposedRoll({ targetActor, label, dice, score, stanceBonus }) {
    const read = (form) => ({
      dice: DICES.find(({ id }) => id === form.elements.dice.value).formula,
      modifier: Math.trunc(Number(form.elements.modifier.value)) || 0,
    })
    const content = await foundry.applications.handlebars.renderTemplate("systems/co2/templates/dialogs/opposed-roll-dialog.hbs", {
      name: targetActor.name,
      img: targetActor.img,
      label: game.i18n.localize(label),
      dices: DICES.map((entry) => ({ ...entry, checked: entry.formula === dice })),
      score,
      stanceBonus,
      formula: buildOpposedFormula(dice, [score, stanceBonus]),
    })
    return foundry.applications.api.DialogV2.wait({
      window: { title: game.i18n.format("CO.ui.opposedRollTitle", { name: targetActor.name }) },
      position: { width: 420 },
      classes: ["co", "opposed-roll-dialog"],
      content,
      rejectClose: false,
      buttons: [{ action: "roll", label: "CO.ui.submit", icon: "fa-solid fa-dice-d20", default: true, callback: (_event, button) => read(button.form) }],
      render: (_event, dialog) => {
        const form = dialog.element.querySelector("form")
        form.addEventListener("input", () => {
          const choice = read(form)
          form.querySelector("[data-formula]").textContent = buildOpposedFormula(choice.dice, [score, stanceBonus, choice.modifier])
        })
      },
    })
  }

  /**
   * Déclenche le jet de dommages lié si le jet opposé est un succès (cas legacy sans targetResults).
   * @param {object} params
   * @param {object} params.linkedRoll Données sérialisées du jet de dommages
   * @param {object} params.speaker Speaker du message de chat
   * @param {string} params.rollMode Mode de visibilité du jet
   * @param {object} [params.customEffect] Effet personnalisé à propager au message de dommages
   * @param {object} [params.additionalEffect] Configuration de l'effet additionnel
   */
  static async triggerLinkedDamage({ linkedRoll, speaker, rollMode, customEffect, additionalEffect }) {
    if (!linkedRoll || Object.keys(linkedRoll).length === 0) return
    const damageRoll = Roll.fromData(linkedRoll)
    const damageSystem = {
      subtype: "damage",
      damageParts: damageRoll.options?.damageParts ?? [],
      actionType: damageRoll.options?.actionType ?? "",
      spellCritTotal: damageRoll.options?.spellCritTotal ?? 0,
      isOpposedOrAuto: damageRoll.options?.isOpposedOrAuto ?? false,
    }
    if (customEffect && additionalEffect?.active) {
      damageSystem.customEffect = customEffect
      damageSystem.additionalEffect = additionalEffect
    }
    await damageRoll.toMessage({ style: CONST.CHAT_MESSAGE_STYLES.OTHER, type: "action", system: damageSystem, speaker }, { messageMode: rollMode })
  }

  /**
   * Crée ou met à jour le message de dommages lié à un jet opposé multi-cibles.
   * @param {object} params
   * @param {object} params.linkedRoll Données sérialisées du jet de dommages
   * @param {string|null} params.linkedDamageMessageId ID du message de dommages existant
   * @param {object} params.speaker Speaker du message de chat
   * @param {string} params.rollMode Mode de visibilité du jet
   * @param {Array} params.targetResults Résultats par cible (toutes les cibles)
   * @param {object} [params.customEffect] Effet personnalisé à propager au message de dommages
   * @param {object} [params.additionalEffect] Configuration de l'effet additionnel
   * @returns {Promise<string|null>} L'ID du message de dommages créé ou existant
   */
  static async createOrUpdateDamageMessage({ linkedRoll, linkedDamageMessageId, speaker, rollMode, targetResults, customEffect, additionalEffect }) {
    if (!linkedRoll || Object.keys(linkedRoll).length === 0) return null

    const resolvedTargets = targetResults?.filter((tr) => !tr.needsOppositeRoll) ?? []
    const hasAnySuccess = resolvedTargets.some((tr) => tr.isSuccess)

    if (linkedDamageMessageId) {
      await this.updateDamageMessageTargets({ linkedDamageMessageId, targetResults })
      return linkedDamageMessageId
    }

    if (!hasAnySuccess) return null

    const damageRoll = Roll.fromData(linkedRoll)
    const damageSystem = {
      subtype: "damage",
      damageParts: damageRoll.options?.damageParts ?? [],
      actionType: damageRoll.options?.actionType ?? "",
      spellCritTotal: damageRoll.options?.spellCritTotal ?? 0,
      isOpposedOrAuto: damageRoll.options?.isOpposedOrAuto ?? false,
    }
    if (resolvedTargets.length > 0) damageSystem.targetResults = resolvedTargets
    if (customEffect && additionalEffect?.active) {
      damageSystem.customEffect = customEffect
      damageSystem.additionalEffect = additionalEffect
    }
    const msg = await damageRoll.toMessage({ style: CONST.CHAT_MESSAGE_STYLES.OTHER, type: "action", system: damageSystem, speaker }, { messageMode: rollMode })
    return msg.id
  }

  /**
   * Met à jour les targetResults du message de dommages lié.
   * @param {object} params
   * @param {string} params.linkedDamageMessageId ID du message de dommages
   * @param {Array} params.targetResults Résultats par cible (toutes les cibles)
   */
  static async updateDamageMessageTargets({ linkedDamageMessageId, targetResults }) {
    if (!linkedDamageMessageId) return
    const resolvedTargets = targetResults.filter((tr) => !tr.needsOppositeRoll)
    const updateData = { "system.targetResults": resolvedTargets }
    if (game.user.isGM) {
      const damageMessage = game.messages.get(linkedDamageMessageId)
      if (damageMessage) await damageMessage.update(updateData)
    } else {
      await game.users.activeGM.query("co2.updateTargetResults", {
        existingMessageId: linkedDamageMessageId,
        targetResults: resolvedTargets,
      })
    }
  }

  /**
   * Applique les effets personnalisés si les conditions sont remplies.
   * @param {object} params
   * @param {object} params.customEffect L'effet personnalisé à appliquer
   * @param {object} params.additionalEffect Configuration de l'effet additionnel
   * @param {object} params.result Résultat du jet (isSuccess, isFailure, etc.)
   * @param {Actor} params.targetActor L'acteur cible
   */
  static async applyEffects({ customEffect, additionalEffect, result, targetActor }) {
    if (!customEffect || !additionalEffect || !additionalEffect.active) return
    if (!Resolver.shouldManageAdditionalEffect(result, additionalEffect)) return
    if (game.user.isGM) await targetActor.applyCustomEffect(customEffect)
    else {
      await game.users.activeGM.query("co2.applyCustomEffect", { ce: customEffect, targets: [targetActor.uuid] })
    }
  }

  /**
   * Met à jour un message de chat (via le MJ si nécessaire).
   * @param {object} params
   * @param {ChatMessage} params.message Le message à mettre à jour
   * @param {object} params.updateData Les données de mise à jour
   */
  static async updateMessage({ message, updateData }) {
    if (game.user.isGM) {
      await message.update(updateData)
    } else {
      await game.users.activeGM.query("co2.updateMessageAfterOpposedRoll", {
        existingMessageId: message.id,
        rolls: updateData.rolls,
        result: updateData["system.result"],
        targetResults: updateData["system.targetResults"],
        linkedDamageMessageId: updateData["system.linkedDamageMessageId"],
      })
    }
  }

  /**
   * Dépense un point de chance du défenseur : +10 sur la difficulté du jet opposé.
   * @param {object} params
   * @param {Actor} params.defenderActor L'acteur défenseur
   * @param {ChatMessage} params.message Le message de chat
   * @param {string} [params.targetUuid] UUID de la cible (pour les attaques multi-cibles)
   */
  static async spendDefenderLuckyPoint({ defenderActor, message, targetUuid }) {
    if (!defenderActor) return

    if (defenderActor.system.resources.fortune.value > 0) {
      defenderActor.system.resources.fortune.value -= 1
      await defenderActor.update({ "system.resources.fortune.value": defenderActor.system.resources.fortune.value })
    }

    const rolls = message.rolls
    const currentTargetResults = message.system.targetResults ?? []
    const hasTargetResults = currentTargetResults.length > 0

    if (hasTargetResults && targetUuid) {
      const attackerResult = CORoll.analyseRollResult(rolls[0])
      const newTargetResults = currentTargetResults.map((tr) => {
        if (tr.uuid !== targetUuid || tr.needsOppositeRoll) return tr
        // Le point de chance contre l'échec critique du défenseur, comme pour l'attaquant
        return recomputeOpposedTarget({ ...tr, difficulty: parseInt(tr.difficulty) + 10, opposeIsFumble: false, opposeHasLuckyPoints: false }, attackerResult)
      })
      rolls[0].options.targetResults = newTargetResults
      await this.updateDamageMessageTargets({ linkedDamageMessageId: message.system.linkedDamageMessageId, targetResults: newTargetResults })
      await OpposedRollHandler.updateMessage({ message, updateData: { rolls, "system.targetResults": newTargetResults } })
    } else {
      rolls[0].options.difficulty = parseInt(rolls[0].options.difficulty) + 10
      rolls[0].options.opposeHasLuckyPoints = false
      if (rolls[0].options.opposeOutcome) rolls[0].options.opposeOutcome.isFumble = false
      const newResult = CORoll.analyseRollResult(rolls[0])
      await OpposedRollHandler.updateMessage({ message, updateData: { rolls, "system.result": newResult } })
    }
  }
}
