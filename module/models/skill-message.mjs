import BaseMessageData from "./base-message.mjs"
import { CORoll } from "../documents/roll.mjs"
import { applyCheckConsequences } from "./check-message.mjs"
import OpposedRollHandler from "../helpers/opposed-roll.mjs"

export default class SkillMessageData extends BaseMessageData {
  static defineSchema() {
    const fields = foundry.data.fields
    return foundry.utils.mergeObject(super.defineSchema(), {
      result: new fields.ObjectField(),
      pendingConsequences: new fields.ObjectField({ required: false }),
    })
  }

  /**
   * Ajoute les listeners du message
   * @async
   * @param {HTMLElement} html Élément HTML représentant le message à modifier.
   */
  async addListeners(html) {
    const luckyButton = html.querySelector(".lp-button-skill")
    const displayButton = game.user.isGM || this.parent.isAuthor

    // Click sur le bouton de chance sur un skill
    if (luckyButton && displayButton) {
      luckyButton.addEventListener("click", async (event) => {
        event.preventDefault()
        event.stopPropagation()
        const messageId = event.currentTarget.closest(".message").dataset.messageId
        const message = game.messages.get(messageId)

        let rolls = message.rolls
        rolls[0].options.bonus = String(parseInt(rolls[0].options.bonus) + 10)
        rolls[0].options.hasLuckyPoints = false
        rolls[0].options.hasPendingConsequences = false
        rolls[0].options.luckyPointUsed = true
        rolls[0]._total = parseInt(rolls[0].total) + 10

        let newResult = CORoll.analyseRollResult(rolls[0])
        // L'acteur consomme son point de chance
        const actorId = rolls[0].options.actorId
        const actor = game.actors.get(actorId)
        if (actor.system.resources.fortune.value > 0) {
          actor.system.resources.fortune.value -= 1
          await actor.update({ "system.resources.fortune.value": actor.system.resources.fortune.value })
        }

        // Application des conséquences différées si présentes
        const pendingConsequences = message.system.pendingConsequences
        if (pendingConsequences && Object.keys(pendingConsequences).length > 0) {
          await applyCheckConsequences(newResult, pendingConsequences, actor)
        }

        // Mise à jour du message de chat
        // Le MJ peut mettre à jour le message de chat
        if (game.user.isGM) {
          await message.update({ rolls: rolls, "system.result": newResult })
        }
        // Sinon on émet un message pour mettre à jour le message de chat
        else {
          await game.users.activeGM.query("co2.updateMessageAfterLuck", { existingMessageId: message.id, rolls: rolls, result: newResult })
        }
      })
    }

    // Click sur le bouton d'acceptation du résultat (conséquences différées)
    const acceptButton = html.querySelector(".accept-result-button")
    if (acceptButton && displayButton) {
      acceptButton.addEventListener("click", async (event) => {
        event.preventDefault()
        event.stopPropagation()
        const messageId = event.currentTarget.closest(".message").dataset.messageId
        const message = game.messages.get(messageId)

        let rolls = message.rolls
        const actorId = rolls[0].options.actorId
        const actor = game.actors.get(actorId)
        const currentResult = message.system.result

        // Application des conséquences différées
        const pendingConsequences = message.system.pendingConsequences
        if (pendingConsequences && Object.keys(pendingConsequences).length > 0) {
          await applyCheckConsequences(currentResult, pendingConsequences, actor)
        }

        // Masquer les boutons de chance et d'acceptation
        rolls[0].options.hasLuckyPoints = false
        rolls[0].options.hasPendingConsequences = false

        // Mise à jour du message de chat
        if (game.user.isGM) {
          await message.update({ rolls: rolls, "system.result": currentResult })
        } else {
          await game.users.activeGM.query("co2.updateMessageAfterLuck", { existingMessageId: message.id, rolls: rolls, result: currentResult })
        }
      })
    }

    // Click sur le bouton de jet opposé
    const oppositeButton = html.querySelector(".opposite-roll")

    if (oppositeButton) {
      const targetUuid = oppositeButton.dataset.oppositeTarget
      const targetActor = targetUuid ? fromUuidSync(targetUuid) : null
      const hasTargets = this.targets?.length > 0
      const canClick = game.user.isGM || !hasTargets || (targetActor && targetActor.isOwner)

      if (!canClick) {
        oppositeButton.style.visibility = "hidden"
        return
      }

      oppositeButton.addEventListener("click", async (event) => {
        event.preventDefault()
        event.stopPropagation()
        const messageId = event.currentTarget.closest(".message").dataset.messageId
        if (!messageId) return
        const message = game.messages.get(messageId)

        const dataset = event.currentTarget.dataset
        const oppositeValue = dataset.oppositeValue
        const oppositeTarget = dataset.oppositeTarget

        const targetActor = oppositeTarget ? fromUuidSync(oppositeTarget) : game.user.character
        if (!targetActor) return

        const withDialog = !event.shiftKey
        const opposed = await OpposedRollHandler.resolveOpposedRoll({ oppositeValue, targetActor, attackerRoll: message.rolls[0], withDialog })
        if (!opposed) return
        const rolls = message.rolls

        // Enrichissement des options du roll pour le rendu J1/J2
        rolls[0].options.oppositeRoll = false
        rolls[0].options.difficulty = opposed.total
        rolls[0].options.opposeResult = opposed.resultStr
        rolls[0].options.opposeTooltip = opposed.tooltipStr
        rolls[0].options.opposeActorName = opposed.actorName
        rolls[0].options.opposeActorId = opposed.actorId
        rolls[0].options.opposeHasLuckyPoints = opposed.hasLuckyPoints
        if (opposed.skillUsed) rolls[0].options.opposeSkillUsed = opposed.skillUsed
        if (opposed.flavor) rolls[0].options.opposeFlavor = opposed.flavor

        // Le jet du défenseur est mémorisé : l'analyse du jet en tient compte, y compris à l'affichage et après un point de chance
        rolls[0].options.opposeOutcome = { isCritical: opposed.resultAnalysis.isCritical, isFumble: opposed.resultAnalysis.isFumble }
        const newResult = CORoll.analyseRollResult(rolls[0])

        if (newResult.isSuccess) {
          await OpposedRollHandler.triggerLinkedDamage({
            linkedRoll: message.system.linkedRoll,
            speaker: message.speaker,
            rollMode: rolls[0].options.rollMode,
          })
        }

        await OpposedRollHandler.applyEffects({
          customEffect: message.system.customEffect,
          additionalEffect: message.system.additionalEffect,
          result: newResult,
          targetActor,
        })

        await OpposedRollHandler.updateMessage({ message, updateData: { rolls, "system.result": newResult } })
      })
    }

    // Click sur le bouton de chance de PJ2 (jet opposé)
    const opposeLuckyButton = html.querySelector(".lp-button-oppose")
    if (opposeLuckyButton) {
      opposeLuckyButton.addEventListener("click", async (event) => {
        event.preventDefault()
        event.stopPropagation()
        const messageId = event.currentTarget.closest(".message").dataset.messageId
        const message = game.messages.get(messageId)

        const rolls = message.rolls
        const opposeActorId = rolls[0].options.opposeActorId
        const opposeActor = game.actors.get(opposeActorId)
        if (!opposeActor) return

        await OpposedRollHandler.spendDefenderLuckyPoint({ defenderActor: opposeActor, message })
      })
    }
  }
}
