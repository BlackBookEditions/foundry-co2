import BaseMessageData from "./base-message.mjs"
import CustomEffectData from "./schemas/custom-effect.mjs"
import { CORoll } from "../documents/roll.mjs"
import Hitpoints from "../helpers/hitpoints.mjs"
import { Resolver } from "./schemas/resolver.mjs"
import Utils from "../helpers/utils.mjs"
import OpposedRollHandler from "../helpers/opposed-roll.mjs"
import { computeOpposedOutcome, getRolledDices } from "../helpers/opposed-outcome.mjs"
import COChatMessage from "../documents/chat-message.mjs"
import ManeuverHandler from "../helpers/maneuver-handler.mjs"
import { computeEffectiveDamage, isDrRelevant, normalizeDamageParts } from "../helpers/damage-rules.mjs"

export default class ActionMessageData extends BaseMessageData {
  static defineSchema() {
    const fields = foundry.data.fields
    return foundry.utils.mergeObject(super.defineSchema(), {
      subtype: new fields.StringField({
        required: true,
        choices: Object.values(SYSTEM.CHAT_MESSAGE_TYPES),
        initial: SYSTEM.CHAT_MESSAGE_TYPES.UNKNOWN,
      }),
      result: new fields.ObjectField(),
      targetResults: new fields.ArrayField(
        new fields.SchemaField({
          uuid: new fields.StringField({ required: false, nullable: true, blank: true }),
          name: new fields.StringField({ required: false, nullable: true, blank: true }),
          img: new fields.StringField({ required: false, nullable: true, blank: true }),
          difficulty: new fields.NumberField({ required: false, nullable: true, integer: true }),
          isSuccess: new fields.BooleanField({ initial: false }),
          isFailure: new fields.BooleanField({ initial: false }),
          isCritical: new fields.BooleanField({ initial: false }),
          isFumble: new fields.BooleanField({ initial: false }),
          isTie: new fields.BooleanField({ initial: false }),
          needsOppositeRoll: new fields.BooleanField({ initial: false }),
          opposeActorId: new fields.StringField({ required: false, nullable: true, blank: true }),
          opposeHasLuckyPoints: new fields.BooleanField({ initial: false }),
          opposeIsCritical: new fields.BooleanField({ initial: false }),
          opposeIsFumble: new fields.BooleanField({ initial: false }),
          opposeRollFormula: new fields.StringField({ required: false, nullable: true, blank: true }),
          opposeDices: new fields.ArrayField(new fields.ObjectField(), { required: false, initial: [] }),
          appliedMultiplier: new fields.NumberField({ required: false, nullable: true, initial: null }),
          appliedDrChecked: new fields.BooleanField({ initial: true }),
          appliedCrit: new fields.BooleanField({ required: false, nullable: true, initial: null }),
          forcedDamage: new fields.NumberField({ required: false, nullable: true, initial: null }),
        }),
        { required: false, initial: [] },
      ),
      damageParts: new fields.ArrayField(new fields.ObjectField(), { required: false, initial: [] }),
      actionType: new fields.StringField({ required: false, blank: true, initial: "" }),
      spellCritTotal: new fields.NumberField({ required: false, nullable: true, initial: 0 }),
      isOpposedOrAuto: new fields.BooleanField({ initial: false }),
      appliedTempDamage: new fields.BooleanField({ required: false, nullable: true, initial: null }),
      linkedRoll: new fields.ObjectField(),
      linkedDamageMessageId: new fields.StringField({ required: false, nullable: true, blank: true }),
      oppositeValue: new fields.StringField({ required: false, nullable: true, blank: true }),
      customEffect: new fields.EmbeddedDataField(CustomEffectData),
      additionalEffect: new fields.SchemaField({
        active: new fields.BooleanField({ initial: false }),
        applyOn: new fields.StringField({ required: true, choices: SYSTEM.RESOLVER_RESULT, initial: SYSTEM.RESOLVER_RESULT.success.id }),
        successThreshold: new fields.NumberField({ integer: true, positive: true }),
        statuses: new fields.SetField(new fields.StringField({ required: true, blank: true, choices: SYSTEM.RESOLVER_ADDITIONAL_EFFECT_STATUS })),
        duration: new fields.StringField({ required: true, nullable: false, initial: "0" }),
        unit: new fields.StringField({ required: true, choices: SYSTEM.COMBAT_UNITE, initial: SYSTEM.COMBAT_UNITE.round.id }),
        formula: new fields.StringField({ required: false }),
        formulaType: new fields.StringField({ required: false, choices: SYSTEM.RESOLVER_FORMULA_TYPE }),
        elementType: new fields.StringField({ required: false }),
      }),
      effectsApplied: new fields.BooleanField({ initial: false }),
      applyOn: new fields.StringField({ required: false }), // Deprecated
    })
  }

  get isAttack() {
    return this.subtype === SYSTEM.CHAT_MESSAGE_TYPES.ATTACK
  }

  get isDamage() {
    return this.subtype === SYSTEM.CHAT_MESSAGE_TYPES.DAMAGE
  }

  get isFailure() {
    return this.isAttack && this.result.isFailure
  }

  /**
   * Modifie le contenu HTML d'un message
   * @async
   * @param {COChatMessage} message Le document ChatMessage en cours de rendu.
   * @param {HTMLElement} html Élément HTML représentant le message à modifier.
   * @returns {Promise<void>} Résout lorsque le HTML a été mis à jour.
   */
  async alterMessageHTML(message, html) {
    // Message d'attaque
    if (this.isAttack) {
      // Affichage des cibles
      const targetsSection = html.querySelector(".targets")
      if (!targetsSection) return

      const hasTargetResults = message.system.targetResults?.length > 0
      // Rendu legacy : si on n'a pas de targetResults (anciens messages), on injecte la liste portrait+nom en JS
      if (!hasTargetResults) {
        const targetActors = Array.from(message.system.targets)
        if (targetActors.length > 0) {
          const targetList = document.createElement("ul")
          targetList.classList.add("target-list")
          targetActors.forEach((actorUuid) => {
            const actor = fromUuidSync(actorUuid)
            if (!actor) return
            const listItem = document.createElement("li")
            listItem.classList.add("target-row")
            listItem.dataset.targetUuid = actorUuid
            const img = document.createElement("img")
            img.src = actor.img
            img.classList.add("target-actor-img")
            listItem.appendChild(img)
            const name = document.createElement("span")
            name.textContent = actor.name
            name.classList.add("target-name")
            listItem.appendChild(name)
            targetList.appendChild(listItem)
          })
          targetsSection.appendChild(targetList)
        }
      }

      // Affiche ou non la difficulté
      const displayDifficulty = game.settings.get("co2", "displayDifficulty")
      if (displayDifficulty === "gm" && !game.user.isGM) {
        html.querySelectorAll(".display-difficulty").forEach((elt) => {
          elt.remove()
        })
      }

      // Bouton "Appliquer les effets" pour les jets opposés sans dommages
      const hasCustomEffect = message.system.customEffect && message.system.additionalEffect?.active
      const hasLinkedDamage = message.system.linkedRoll && Object.keys(message.system.linkedRoll).length > 0
      const hasOpposedRoll = !!message.system.oppositeValue
      if (hasCustomEffect && !hasLinkedDamage && hasOpposedRoll && !message.system.effectsApplied) {
        const targetResults = message.system.targetResults ?? []
        // Sans cible remplissant la condition de l'effet, le bouton ne poserait rien
        const isApplicable = (result) => Resolver.shouldManageAdditionalEffect(result, message.system.additionalEffect)
        const hasResolvedOppose = targetResults.some((tr) => !tr.needsOppositeRoll && tr.opposeActorId && isApplicable(tr))
        const singleTargetResolved = targetResults.length === 0 && !!message.rolls?.[0]?.options?.opposeResult && isApplicable(CORoll.analyseRollResult(message.rolls[0]))
        if (hasResolvedOppose || singleTargetResolved) {
          const canApply = game.user.isGM || (game.settings.get("co2", "allowPlayersToModifyTargets") && this.parent.isAuthor)
          if (canApply) {
            const footer = html.querySelector(".card-footer")
            if (footer) {
              const btn = document.createElement("button")
              btn.type = "button"
              btn.classList.add("apply-btn", "apply-effects-btn")
              btn.innerHTML = `<i class="fa-solid fa-wand-magic-sparkles"></i> ${game.i18n.localize("CO.ui.applyEffects")}`
              footer.appendChild(btn)
            }
          }
        }
      }

      // Suites d'une manœuvre de combat réussie
      ManeuverHandler.addFollowUps(message, html)
    }
    // Message de dommages
    else {
      // Affiche ou non le panneau d'application des dommages
      // Visible uniquement par le MJ ou l'auteur du message si l'option est activée
      if (!game.settings.get("co2", "allowPlayersToModifyTargets") && !game.user.isGM) {
        const applyCollapsible = html.querySelector(".apply-collapsible")
        if (applyCollapsible) applyCollapsible.style.display = "none"
      }

      // Restaure l'état de la checkbox DM temporaires
      const tempDmCheckbox = html.querySelector("#tempDm")
      if (tempDmCheckbox && message.system.appliedTempDamage !== null) {
        tempDmCheckbox.checked = message.system.appliedTempDamage
      }

      // Restaure l'état persisté (multiplicateurs, crit et RD) et calcule les dommages ajustés pour chaque cible
      const total = parseInt(html.querySelector(".damage-card")?.dataset.total) || 0
      const cof2Critical = Boolean(game.system.CONST.rules.cof2Critical)
      const damageTargetResults = message.system.targetResults ?? []
      damageTargetResults.forEach((tr) => {
        const row = html.querySelector(`.apply-target-row[data-target-uuid="${tr.uuid}"][data-source="targeted"]`)
        if (!row) return

        // RD de la cible
        const targetActor = fromUuidSync(tr.uuid)
        const targetDr = targetActor?.system?.combat?.dr?.value ?? 0
        row.dataset.targetDr = targetDr

        // Restaure l'état de la case RD (sa visibilité est gérée par l'affichage des dommages) et de la case Critique
        const drCheckbox = row.querySelector(".target-dr")
        if (drCheckbox) drCheckbox.checked = tr.appliedDrChecked
        const critCheckbox = row.querySelector(".target-crit")
        if (critCheckbox) {
          critCheckbox.checked = tr.appliedCrit !== null && tr.appliedCrit !== undefined ? tr.appliedCrit : Boolean(tr.isCritical)
        }

        // Multiplicateur par défaut basé sur le résultat (en COF2, le critique est géré par la case Crit)
        const defaultMultiplier = tr.isFailure || tr.isTie ? 0 : !cof2Critical && tr.isCritical ? 2 : 1

        // Si une valeur a été forcée manuellement, restaure le mode manuel
        if (tr.forcedDamage !== null && tr.forcedDamage !== undefined) {
          ActionMessageData.enterManualMode(row, tr.forcedDamage)
          row.dataset.autoMultiplier = defaultMultiplier
        } else {
          // Restaure le multiplicateur : appliedMultiplier si défini, sinon défaut basé sur le résultat
          const effectiveMultiplier = tr.appliedMultiplier !== null && tr.appliedMultiplier !== undefined ? tr.appliedMultiplier : defaultMultiplier
          row.querySelectorAll(".multiplier-btn").forEach((btn) => {
            btn.classList.toggle("active", parseFloat(btn.dataset.multiplier) === effectiveMultiplier)
          })

          // Recalcul de l'affichage des dommages avec types & défenses
          const activeBtn = row.querySelector(".multiplier-btn.active")
          const multiplier = activeBtn ? parseFloat(activeBtn.dataset.multiplier) : 1
          const drChecked = drCheckbox?.checked ?? true
          const critChecked = critCheckbox?.checked ?? Boolean(tr.isCritical)
          ActionMessageData.refreshRowDamageDisplay(row, message, targetActor, total, multiplier, drChecked, critChecked)
        }
      })
    }
  }

  /**
   * Ajoute les listeners du message
   * @async
   * @param {HTMLElement} html Élément HTML représentant le message à modifier.
   */
  async addListeners(html) {
    // Message d'attaque
    if (this.isAttack) {
      // Click sur le bouton de chance si c'est un jet d'attaque raté
      // Si la difficulté n'est visible que par le MJ, le joueur ne connaît pas le résultat : on active le bouton dans tous les cas
      const displayDifficulty = game.settings.get("co2", "displayDifficulty")
      const anyTargetFailure = this.targetResults.some((tr) => tr.isFailure || tr.isTie)
      if (this.isFailure || this.result.isTie || anyTargetFailure || displayDifficulty === "gm") {
        const luckyButton = html.querySelector(".lp-button-attack")
        const displayButton = game.user.isGM || this.parent.isAuthor

        if (luckyButton && displayButton) {
          luckyButton.addEventListener("click", async (event) => {
            event.preventDefault()
            event.stopPropagation()
            const messageId = event.currentTarget.closest(".message").dataset.messageId
            if (!messageId) return
            const message = game.messages.get(messageId)

            let rolls = this.parent.rolls
            rolls[0].options.bonus = String(parseInt(rolls[0].options.bonus) + 10)
            rolls[0].options.hasLuckyPoints = false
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

            // Recalcul des résultats par cible avec le nouveau total
            const currentTargetResults = message.system.targetResults ?? []
            let newTargetResults = currentTargetResults
            if (currentTargetResults.length > 0) {
              newTargetResults = Utils.recomputeTargetResults(currentTargetResults, rolls[0].total, newResult)
              rolls[0].options.targetResults = newTargetResults
            }

            // Gestion du message de dommages après le point de chance
            const displayDifficulty = game.settings.get("co2", "displayDifficulty")
            const anyRowSuccess = newTargetResults.some((tr) => tr.isSuccess)
            const shouldTriggerDamage = currentTargetResults.length > 0 ? anyRowSuccess : newResult.isSuccess
            const hasLinkedRoll = message.system.linkedRoll && Object.keys(message.system.linkedRoll).length > 0

            if (message.system.linkedDamageMessageId && hasLinkedRoll) {
              // Message de dommages créé par le système de jets opposés : mise à jour via l'ID stocké
              await OpposedRollHandler.updateDamageMessageTargets({
                linkedDamageMessageId: message.system.linkedDamageMessageId,
                targetResults: newTargetResults,
              })
            } else if (game.settings.get("co2", "useComboRolls") && hasLinkedRoll) {
              // Un message de dommages existe déjà si la difficulté est masquée (MJ) ou si le résultat global était un succès
              const damageMessageExists = displayDifficulty === "gm" || this.result?.isSuccess

              if (damageMessageExists && currentTargetResults.length > 0) {
                // Mise à jour du message de dommages existant
                const allMessages = game.messages.contents
                const attackIdx = allMessages.indexOf(message)
                if (attackIdx >= 0) {
                  const damageMessage = allMessages.slice(attackIdx + 1).find((m) => m.system?.subtype === "damage")
                  if (damageMessage) {
                    const updatedDamageTargetResults = (damageMessage.system.targetResults ?? []).map((dtr) => {
                      const match = newTargetResults.find((ntr) => ntr.uuid === dtr.uuid)
                      if (match && match.isSuccess !== dtr.isSuccess) {
                        return { ...dtr, isSuccess: match.isSuccess, isFailure: match.isFailure, isCritical: match.isCritical, isFumble: match.isFumble, appliedMultiplier: null }
                      }
                      return dtr
                    })
                    const dmgUpdateData = { "system.targetResults": updatedDamageTargetResults }
                    if (message.system.customEffect && message.system.additionalEffect?.active && !damageMessage.system.customEffect) {
                      dmgUpdateData["system.customEffect"] = message.system.customEffect
                      dmgUpdateData["system.additionalEffect"] = message.system.additionalEffect
                    }
                    if (game.user.isGM) {
                      await damageMessage.update(dmgUpdateData)
                    } else {
                      await game.users.activeGM.query("co2.updateTargetResults", {
                        existingMessageId: damageMessage.id,
                        targetResults: updatedDamageTargetResults,
                        customEffect: dmgUpdateData["system.customEffect"],
                        additionalEffect: dmgUpdateData["system.additionalEffect"],
                      })
                    }
                  }
                }
              } else if (shouldTriggerDamage) {
                // Création d'un nouveau message de dommages
                const damageRoll = Roll.fromData(message.system.linkedRoll)
                const damageSystem = {
                  subtype: "damage",
                  damageParts: damageRoll.options?.damageParts ?? [],
                  actionType: damageRoll.options?.actionType ?? "",
                  spellCritTotal: damageRoll.options?.spellCritTotal ?? 0,
                  isOpposedOrAuto: damageRoll.options?.isOpposedOrAuto ?? false,
                }
                if (currentTargetResults.length > 0) damageSystem.targetResults = newTargetResults
                if (message.system.customEffect && message.system.additionalEffect?.active) {
                  damageSystem.customEffect = message.system.customEffect
                  damageSystem.additionalEffect = message.system.additionalEffect
                }
                await damageRoll.toMessage(
                  { style: CONST.CHAT_MESSAGE_STYLES.OTHER, type: "action", system: damageSystem, speaker: message.speaker },
                  { messageMode: rolls[0].options.rollMode },
                )
              }
            }

            // Gestion des custom effects
            // Les effets sont gérés via le message de dégâts (bouton "Appliquer DM") quand un tel message existe
            const hasOpposedRoll = !!message.system.oppositeValue
            const customEffect = message.system.customEffect
            const additionalEffect = message.system.additionalEffect
            const damageCardWillHandleEffect = hasOpposedRoll || (hasLinkedRoll && (!!message.system.linkedDamageMessageId || game.settings.get("co2", "useComboRolls")))
            if (customEffect && additionalEffect && additionalEffect.active && !damageCardWillHandleEffect && Resolver.shouldManageAdditionalEffect(newResult, additionalEffect)) {
              const target = message.system.targets.length > 0 ? message.system.targets[0] : null
              if (target) {
                const targetActor = fromUuidSync(target)
                if (game.user.isGM) await targetActor.applyCustomEffect(customEffect)
                else {
                  await game.users.activeGM.query("co2.applyCustomEffect", { ce: customEffect, targets: [targetActor.uuid] })
                }
              }
            }

            // Mise à jour du message de chat
            const updateData = { rolls: rolls, "system.result": newResult }
            if (currentTargetResults.length > 0) updateData["system.targetResults"] = newTargetResults

            if (game.user.isGM) {
              await message.update(updateData)
            } else {
              await game.users.activeGM.query("co2.updateMessageAfterLuck", {
                existingMessageId: message.id,
                rolls: rolls,
                result: newResult,
                targetResults: currentTargetResults.length > 0 ? newTargetResults : undefined,
              })
            }
          })
        }
      }

      // Click sur le(s) bouton(s) de jet opposé
      const oppositeButtons = html.querySelectorAll(".opposite-roll")

      if (oppositeButtons.length > 0) {
        oppositeButtons.forEach((oppositeButton) => {
          const targetUuid = oppositeButton.dataset.oppositeTarget
          const targetActor = targetUuid ? fromUuidSync(targetUuid) : null
          if (!targetActor) return

          const canClick = game.user.isGM || targetActor.isOwner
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

            const targetActor = fromUuidSync(oppositeTarget)
            if (!targetActor) return

            if (!oppositeValue.startsWith("@oppose.")) {
              console.warn("On clique sur un bouton d'opposition qui n'a pas le terme oppose : ", oppositeValue)
              return
            }

            const withDialog = !event.shiftKey
            const opposed = await OpposedRollHandler.resolveOpposedRoll({ oppositeValue, targetActor, attackerRoll: message.rolls[0], withDialog })
            if (!opposed) return
            // Le message a pu changer pendant que la fenêtre était ouverte : autre cible résolue, point de chance, ou jet déjà fait pour cette cible
            if (message.system.targetResults?.some((tr) => tr.uuid === oppositeTarget && !tr.needsOppositeRoll)) return
            const rolls = message.rolls

            const attackerResult = CORoll.analyseRollResult(rolls[0])
            const { isCritical: opposeIsCritical, isFumble: opposeIsFumble } = opposed.resultAnalysis
            const outcome = computeOpposedOutcome({
              attacker: attackerResult,
              defender: { total: opposed.total, isCritical: opposeIsCritical, isFumble: opposeIsFumble },
            })

            // Mise à jour de targetResults (par cible) ou fallback legacy (system.result)
            const currentTargetResults = message.system.targetResults ?? []
            const hasTargetResults = currentTargetResults.length > 0
            let newTargetResults = currentTargetResults
            let newGlobalResult = null

            if (hasTargetResults) {
              newTargetResults = currentTargetResults.map((tr) => {
                if (tr.uuid !== oppositeTarget) return tr
                return {
                  ...tr,
                  difficulty: opposed.total,
                  ...outcome,
                  needsOppositeRoll: false,
                  opposeIsCritical,
                  opposeIsFumble,
                  opposeActorId: opposed.actorId,
                  opposeHasLuckyPoints: opposed.hasLuckyPoints,
                  opposeRollFormula: opposed.roll.formula,
                  opposeDices: getRolledDices(opposed.roll),
                }
              })
              rolls[0].options.targetResults = newTargetResults
            } else {
              rolls[0].options.oppositeRoll = false
              rolls[0].options.difficulty = opposed.total
              rolls[0].options.opposeResult = opposed.resultStr
              rolls[0].options.opposeTooltip = opposed.tooltipStr
              rolls[0].options.opposeHasLuckyPoints = opposed.hasLuckyPoints
              rolls[0].options.opposeActorId = opposed.actorId
              rolls[0].options.opposeOutcome = { isCritical: opposeIsCritical, isFumble: opposeIsFumble }
              newGlobalResult = CORoll.analyseRollResult(rolls[0])
            }

            // Gestion du message de dommages (création ou mise à jour)
            let damageMessageId = null
            if (hasTargetResults) {
              damageMessageId = await OpposedRollHandler.createOrUpdateDamageMessage({
                linkedRoll: message.system.linkedRoll,
                linkedDamageMessageId: message.system.linkedDamageMessageId,
                speaker: message.speaker,
                rollMode: rolls[0].options.rollMode,
                targetResults: newTargetResults,
                customEffect: message.system.customEffect,
                additionalEffect: message.system.additionalEffect,
              })
            } else if (outcome.isSuccess) {
              await OpposedRollHandler.triggerLinkedDamage({
                linkedRoll: message.system.linkedRoll,
                speaker: message.speaker,
                rollMode: rolls[0].options.rollMode,
                customEffect: message.system.customEffect,
                additionalEffect: message.system.additionalEffect,
              })
            }

            // Gestion des custom effects — différée au bouton "Appliquer les DM" ou "Appliquer les effets"
            const hasLinkedDamage = message.system.linkedRoll && Object.keys(message.system.linkedRoll).length > 0
            if (!hasLinkedDamage) {
              if (message.system.effectsApplied) {
                const rowResultForEffect = { ...attackerResult, ...outcome }
                await OpposedRollHandler.applyEffects({
                  customEffect: message.system.customEffect,
                  additionalEffect: message.system.additionalEffect,
                  result: rowResultForEffect,
                  targetActor,
                })
              }
            }

            // Mise à jour du message de chat
            const updateData = { rolls }
            if (hasTargetResults) updateData["system.targetResults"] = newTargetResults
            else updateData["system.result"] = newGlobalResult
            if (damageMessageId && damageMessageId !== message.system.linkedDamageMessageId) {
              updateData["system.linkedDamageMessageId"] = damageMessageId
            }

            await OpposedRollHandler.updateMessage({ message, updateData })
          })
        })
      }

      // Click sur le(s) bouton(s) de point de chance du défenseur (jet opposé)
      const opposeLuckyButtons = html.querySelectorAll(".lp-button-oppose-target")
      if (opposeLuckyButtons.length > 0) {
        opposeLuckyButtons.forEach((btn) => {
          const actorId = btn.dataset.actorId
          const defenderActor = actorId ? game.actors.get(actorId) : null
          if (!defenderActor || (!game.user.isGM && !defenderActor.isOwner)) return

          btn.addEventListener("click", async (event) => {
            event.preventDefault()
            event.stopPropagation()
            const messageId = event.currentTarget.closest(".message").dataset.messageId
            if (!messageId) return
            const message = game.messages.get(messageId)

            const targetUuid = event.currentTarget.dataset.targetUuid
            await OpposedRollHandler.spendDefenderLuckyPoint({ defenderActor, message, targetUuid })
          })
        })
      }

      // Click sur le bouton "Appliquer les effets" (jets opposés sans dommages)
      const applyEffectsBtn = html.querySelector(".apply-effects-btn")
      if (applyEffectsBtn) {
        applyEffectsBtn.addEventListener("click", async (event) => {
          event.preventDefault()
          event.stopPropagation()
          const messageId = event.currentTarget.closest(".message").dataset.messageId
          if (!messageId) return
          const message = game.messages.get(messageId)
          if (message.system.effectsApplied) return

          const customEffect = message.system.customEffect
          const additionalEffect = message.system.additionalEffect
          if (!customEffect || !additionalEffect?.active) return

          const targetResults = message.system.targetResults ?? []
          if (targetResults.length > 0) {
            for (const tr of targetResults) {
              if (tr.needsOppositeRoll) continue
              const result = { isSuccess: tr.isSuccess, isFailure: tr.isFailure, isCritical: tr.isCritical, isFumble: tr.isFumble }
              const targetActor = fromUuidSync(tr.uuid)
              if (targetActor) {
                await OpposedRollHandler.applyEffects({ customEffect, additionalEffect, result, targetActor })
              }
            }
          } else {
            const rolls = message.rolls
            const result = CORoll.analyseRollResult(rolls[0])
            for (const uuid of message.system.targets ?? []) {
              const targetActor = fromUuidSync(uuid)
              if (targetActor) {
                await OpposedRollHandler.applyEffects({ customEffect, additionalEffect, result, targetActor })
              }
            }
          }

          if (game.user.isGM) {
            await message.update({ "system.effectsApplied": true })
          } else {
            await game.users.activeGM.query("co2.updateMessageAfterOpposedRoll", { existingMessageId: message.id, effectsApplied: true })
          }
          await ManeuverHandler.askKnockoutTest(message)
        })
      }

      const associatedActor = this.parent.getAssociatedActor?.()
      const canInteractWithTargets = game.user.isGM || this.parent.isAuthor || associatedActor?.isOwner
      let highlightedTargetToken = null
      const targetRows = html.querySelectorAll(".target-row[data-target-uuid]")
      if (targetRows.length > 0) {
        targetRows.forEach((targetRow) => {
          if (!canInteractWithTargets) return

          targetRow.classList.add("is-interactive")

          targetRow.addEventListener("click", async (event) => {
            if (event.target.closest("button, a")) return
            event.preventDefault()
            event.stopPropagation()

            const targetReference = Utils.resolveChatTargetReference(event.currentTarget.dataset.targetUuid)
            const targetToken = targetReference?.token
            if (!targetReference?.canLocate || !targetToken || !canvas?.ready) return

            if (targetReference.canControl) {
              targetToken.control({ releaseOthers: !event.shiftKey })
            }
            await canvas.animatePan(targetToken.center)
          })

          targetRow.addEventListener("pointerover", (event) => {
            const targetReference = Utils.resolveChatTargetReference(event.currentTarget.dataset.targetUuid)
            const targetToken = targetReference?.token
            if (!targetReference?.canLocate || !targetToken?.isVisible || targetToken.controlled) return

            targetToken._onHoverIn(event, { hoverOutOthers: true })
            highlightedTargetToken = targetToken
          })

          targetRow.addEventListener("pointerout", (event) => {
            const targetReference = Utils.resolveChatTargetReference(event.currentTarget.dataset.targetUuid)
            const targetToken = targetReference?.token
            if (!targetToken || highlightedTargetToken !== targetToken) return

            targetToken._onHoverOut(event)
            highlightedTargetToken = null
          })
        })
      }
    }
    // Message de dommages
    else {
      // Gestion des boutons d'application des dommages
      if ((game.settings.get("co2", "allowPlayersToModifyTargets") && this.parent.isAuthor) || game.user.isGM) {
        const damageCard = html.querySelector(".damage-card")
        if (!damageCard) return
        const total = parseInt(damageCard.dataset.total) || 0
        const actorId = damageCard.dataset.actorId
        const flavor = damageCard.querySelector(".card-item-name")?.textContent || ""
        const targetList = html.querySelector(".apply-target-list")
        const applyBtn = html.querySelector(".apply-damage-btn")

        // --- Mode tabs: Ciblé / Sélectionné ---
        // Hook controlToken : mise à jour en direct de la liste "Sélectionné"
        let controlTokenHookId = null
        const rebuildDebounced = foundry.utils.debounce(() => this._rebuildSelectedTargets(targetList, total), 50)

        const registerControlTokenHook = () => {
          if (controlTokenHookId !== null) return
          controlTokenHookId = Hooks.on("controlToken", rebuildDebounced)
        }
        const unregisterControlTokenHook = () => {
          if (controlTokenHookId === null) return
          Hooks.off("controlToken", controlTokenHookId)
          controlTokenHookId = null
        }

        const modeBtns = html.querySelectorAll(".apply-mode-btn")
        modeBtns.forEach((btn) => {
          btn.addEventListener("click", (event) => {
            event.preventDefault()
            modeBtns.forEach((b) => b.classList.remove("active"))
            btn.classList.add("active")
            const mode = btn.dataset.mode
            if (targetList) {
              targetList.dataset.activeMode = mode
              if (mode === "selected") {
                this._rebuildSelectedTargets(targetList, total)
                registerControlTokenHook()
              } else {
                unregisterControlTokenHook()
                // Afficher les cibles du message, masquer les sélectionnées
                targetList.querySelectorAll(".apply-target-row").forEach((row) => {
                  row.style.display = row.dataset.source === "targeted" ? "" : "none"
                })
              }
            }
          })
        })

        // Si le mode initial est "selected" (pas de cibles ciblées), enregistrer le hook et construire la liste
        if (targetList?.dataset.activeMode === "selected") {
          this._rebuildSelectedTargets(targetList, total)
          registerControlTokenHook()
        }

        // --- Temp damage checkbox ---
        const tempDmCheckbox = html.querySelector("#tempDm")
        if (tempDmCheckbox) {
          tempDmCheckbox.addEventListener("change", async () => {
            const message = this.parent
            if (game.user.isGM) {
              await message.update({ "system.appliedTempDamage": tempDmCheckbox.checked })
            }
          })
        }

        // --- Multiplier buttons ---
        html.querySelectorAll(".multiplier-btn").forEach((btn) => {
          btn.addEventListener("click", (event) => {
            event.preventDefault()
            const row = btn.closest(".apply-target-row")
            // En mode manuel, les multiplicateurs sont inertes
            if (row.classList.contains("manual")) return
            row.querySelectorAll(".multiplier-btn").forEach((b) => b.classList.remove("active"))
            btn.classList.add("active")
            const multiplier = parseFloat(btn.dataset.multiplier)
            const drCheckbox = row.querySelector(".target-dr")
            const drChecked = drCheckbox?.checked ?? true
            const critChecked = row.querySelector(".target-crit")?.checked ?? false
            const targetActor = row.dataset.targetUuid ? fromUuidSync(row.dataset.targetUuid) : null
            ActionMessageData.refreshRowDamageDisplay(row, this.parent, targetActor, total, multiplier, drChecked, critChecked)
          })
        })

        // --- Crit checkboxes ---
        html.querySelectorAll(".target-crit").forEach((checkbox) => {
          checkbox.addEventListener("change", () => {
            const row = checkbox.closest(".apply-target-row")
            if (row.classList.contains("manual")) return
            const activeBtn = row.querySelector(".multiplier-btn.active")
            const multiplier = activeBtn ? parseFloat(activeBtn.dataset.multiplier) : 1
            const drChecked = row.querySelector(".target-dr")?.checked ?? true
            const targetActor = row.dataset.targetUuid ? fromUuidSync(row.dataset.targetUuid) : null
            ActionMessageData.refreshRowDamageDisplay(row, this.parent, targetActor, total, multiplier, drChecked, checkbox.checked)
          })
        })

        // --- DR checkboxes ---
        html.querySelectorAll(".target-dr").forEach((checkbox) => {
          checkbox.addEventListener("change", () => {
            const row = checkbox.closest(".apply-target-row")
            const targetDr = parseInt(row.dataset.targetDr) || 0
            const dmgDisplay = row.querySelector(".target-damage")
            if (!dmgDisplay) return
            // En mode manuel : base = valeur forcée, multiplicateur figé à 1
            if (row.classList.contains("manual")) {
              const base = parseInt(row.dataset.forcedDamage) || 0
              ActionMessageData.updateDamageDisplay(dmgDisplay, base, 1, checkbox.checked, targetDr)
              return
            }
            const activeBtn = row.querySelector(".multiplier-btn.active")
            const multiplier = activeBtn ? parseFloat(activeBtn.dataset.multiplier) : 1
            const critChecked = row.querySelector(".target-crit")?.checked ?? false
            const targetActor = row.dataset.targetUuid ? fromUuidSync(row.dataset.targetUuid) : null
            ActionMessageData.refreshRowDamageDisplay(row, this.parent, targetActor, total, multiplier, checkbox.checked, critChecked)
          })
        })

        // --- Icône "forcer la valeur" (cibles issues du jet) ---
        html.querySelectorAll('.apply-target-row[data-source="targeted"]').forEach((row) => {
          ActionMessageData.setupForceDamage(row, total, this.parent)
        })

        // --- Apply button ---
        if (applyBtn) {
          applyBtn.addEventListener("click", async (event) => {
            event.preventDefault()
            const tempDamage = html.querySelector("#tempDm")?.checked ?? false
            const rows = targetList.querySelectorAll(".apply-target-row")
            for (const row of rows) {
              if (row.style.display === "none") continue
              const targetUuid = row.dataset.targetUuid
              if (!targetUuid) continue

              let type
              let amount
              // Mode manuel : la valeur forcée remplace le total de base, multiplicateur ignoré (dégâts)
              if (row.classList.contains("manual")) {
                amount = parseInt(row.dataset.forcedDamage) || 0
                type = "full"
              } else {
                const activeBtn = row.querySelector(".multiplier-btn.active")
                const multiplier = activeBtn ? parseFloat(activeBtn.dataset.multiplier) : 1
                if (multiplier === 0) continue

                if (multiplier === 2) type = "double"
                else if (multiplier === 0.5) type = "half"
                else if (multiplier < 0) type = "heal"
                else type = "full"
                amount = total
              }

              const drCheckbox = row.querySelector(".target-dr")
              const drChecked = drCheckbox?.checked ?? true
              const critChecked = row.querySelector(".target-crit")?.checked ?? false
              const message = this.parent
              const msgParts = ActionMessageData.getEffectiveMessageParts(message, total)
              const cof2Critical = Boolean(game.system.CONST.rules.cof2Critical)

              const targetActor = fromUuidSync(targetUuid)
              if (targetActor) {
                const isManual = row.classList.contains("manual")
                await Hitpoints.applyToSingleTarget({
                  targetActor,
                  fromActor: actorId,
                  source: flavor,
                  type,
                  amount,
                  drChecked,
                  tempDamage,
                  damageParts: isManual ? null : msgParts,
                  isCritical: isManual ? false : critChecked,
                  actionType: message.system.actionType || message.rolls?.[0]?.options?.actionType || "melee",
                  isOpposedOrAuto: Boolean(message.system.isOpposedOrAuto || message.rolls?.[0]?.options?.isOpposedOrAuto),
                  spellCritTotal: message.system.spellCritTotal ?? message.rolls?.[0]?.options?.spellCritTotal ?? 0,
                  cof2Critical: isManual ? false : cof2Critical,
                })
              }
            }

            // Application des effets supplémentaires (différée depuis le jet opposé)
            const message = this.parent
            const customEffect = message.system.customEffect
            const additionalEffect = message.system.additionalEffect
            if (customEffect && additionalEffect?.active && !message.system.effectsApplied) {
              const msgTargetResults = message.system.targetResults ?? []
              for (const row of rows) {
                if (row.style.display === "none") continue
                const targetUuid = row.dataset.targetUuid
                if (!targetUuid) continue
                // En mode manuel, l'effet s'applique ; sinon on saute les cibles à x0
                if (!row.classList.contains("manual")) {
                  const activeBtn = row.querySelector(".multiplier-btn.active")
                  const multiplier = activeBtn ? parseFloat(activeBtn.dataset.multiplier) : 1
                  if (multiplier === 0) continue
                }

                const tr = msgTargetResults.find((t) => t.uuid === targetUuid)
                const result = tr ? { isSuccess: tr.isSuccess, isFailure: tr.isFailure, isCritical: tr.isCritical, isFumble: tr.isFumble } : { isSuccess: true, isFailure: false }
                if (!Resolver.shouldManageAdditionalEffect(result, additionalEffect)) continue

                const targetActor = fromUuidSync(targetUuid)
                if (targetActor) {
                  if (game.user.isGM) await targetActor.applyCustomEffect(customEffect)
                  else await game.users.activeGM.query("co2.applyCustomEffect", { ce: customEffect, targets: [targetActor.uuid] })
                }
              }
            }

            // Persistance des choix (multiplicateurs, RD, effectsApplied) pour les cibles issues du jet
            const targetResults = foundry.utils.deepClone(message.system.targetResults ?? [])
            let changed = false
            for (const row of targetList.querySelectorAll('.apply-target-row[data-source="targeted"]')) {
              const uuid = row.dataset.targetUuid
              const isManual = row.classList.contains("manual")
              const activeBtn = row.querySelector(".multiplier-btn.active")
              const mult = activeBtn ? parseFloat(activeBtn.dataset.multiplier) : 1
              const drCheckbox = row.querySelector(".target-dr")
              const drChecked = drCheckbox?.checked ?? true
              const critCheckbox = row.querySelector(".target-crit")
              const critChecked = critCheckbox ? critCheckbox.checked : null
              const forced = isManual ? parseInt(row.dataset.forcedDamage) || 0 : null
              const tr = targetResults.find((t) => t.uuid === uuid)
              if (tr) {
                if (tr.appliedMultiplier !== mult) {
                  tr.appliedMultiplier = mult
                  changed = true
                }
                if (tr.appliedDrChecked !== drChecked) {
                  tr.appliedDrChecked = drChecked
                  changed = true
                }
                if (critChecked !== null && tr.appliedCrit !== critChecked) {
                  tr.appliedCrit = critChecked
                  changed = true
                }
                if ((tr.forcedDamage ?? null) !== forced) {
                  tr.forcedDamage = forced
                  changed = true
                }
              }
            }
            if (message.system.appliedTempDamage !== tempDamage) changed = true
            const shouldMarkEffectsApplied = customEffect && additionalEffect?.active && !message.system.effectsApplied
            if (shouldMarkEffectsApplied) changed = true
            if (changed) {
              const updateData = { "system.targetResults": targetResults, "system.appliedTempDamage": tempDamage }
              if (shouldMarkEffectsApplied) updateData["system.effectsApplied"] = true
              if (game.user.isGM) {
                await message.update(updateData)
              } else {
                await game.users.activeGM.query("co2.updateTargetResults", { existingMessageId: message.id, targetResults, effectsApplied: shouldMarkEffectsApplied || undefined })
              }
            }
          })
        }
      }
    }
  }

  /**
   * Affiche ou masque la case RD d'une ligne cible : elle n'est utile que si la RD change le résultat.
   * @param {HTMLElement} row La ligne de la cible (carte de dommages ou de sauvegarde)
   * @param {boolean} visible
   */
  static toggleDrCheckbox(row, visible) {
    const drLabel = row.querySelector(".target-dr-label")
    if (drLabel) drLabel.style.display = visible ? "" : "none"
  }

  /**
   * Récupère les composantes de dommages d'un message en conservant un éventuel bonus ajouté par hook (ex. BC de COC2).
   * @param {ChatMessage} message
   * @param {number} total
   * @returns {Array<object>}
   */
  static getEffectiveMessageParts(message, total) {
    const rawParts = message?.system?.damageParts?.length > 0 ? message.system.damageParts : message?.rolls?.[0]?.options?.damageParts
    const parts = normalizeDamageParts({ parts: rawParts, fallbackTotal: total })
    if (!game.system.CONST.rules.cof2Critical && parts.length > 0) {
      const partsSum = parts.reduce((sum, p) => sum + (Number(p.total) || 0), 0)
      if (total !== partsSum) parts[0].total += total - partsSum
    }
    return parts
  }

  /**
   * Formate en badges compacts (icône + valeur + infobulle) les affinités retournées par `computeEffectiveDamage`.
   * @param {Array<object>} badges
   * @returns {Array<{ kind: string, icon: string, label: string, tooltip: string }>}
   */
  static formatAffinityBadges(badges) {
    const getTypeDef = (id) => (id === SYSTEM.DAMAGE_ALL_TARGET.id ? SYSTEM.DAMAGE_ALL_TARGET : (SYSTEM.DAMAGE_TYPES[id] ?? null))
    const getQualityDef = (id) => (id && SYSTEM.DAMAGE_QUALITIES[id] ? SYSTEM.DAMAGE_QUALITIES[id] : null)
    const localizeType = (id) => {
      const def = getTypeDef(id) ?? getQualityDef(id)
      return def ? game.i18n.localize(def.label) : id || ""
    }
    return (badges ?? []).map((b) => {
      const typeDef = getTypeDef(b.type)
      const qualityDef = getQualityDef(b.type)
      const qualityIcon = qualityDef ? (qualityDef.icon ?? "fa-solid fa-star") : ""
      const typeIcon = typeDef?.icon ?? qualityIcon
      const typeLabel = localizeType(b.type)
      switch (b.kind) {
        case "immune":
          return {
            kind: b.kind,
            icon: typeIcon,
            label: "×0",
            tooltip: game.i18n.format("CO.damageTraits.badges.immune", { type: typeLabel }),
          }
        case "resistant":
          return {
            kind: b.kind,
            icon: typeIcon,
            label: "×½",
            tooltip: game.i18n.format("CO.damageTraits.badges.resistant", { type: typeLabel }),
          }
        case "vulnerable": {
          const vulnIcon = typeIcon || "fa-solid fa-triangle-exclamation"
          return {
            kind: b.kind,
            icon: vulnIcon,
            label: "×2",
            tooltip: typeLabel ? `${game.i18n.localize("CO.damageTraits.badges.vulnerable")} (${typeLabel})` : game.i18n.localize("CO.damageTraits.badges.vulnerable"),
          }
        }
        case "drTyped":
          return {
            kind: b.kind,
            icon: typeIcon,
            label: `-${b.value}`,
            tooltip: `${game.i18n.format("CO.damageTraits.badges.dr", { value: b.value })} ${typeLabel}`,
          }
        case "dr":
          return {
            kind: b.kind,
            icon: "fa-solid fa-shield",
            label: `-${b.value}`,
            tooltip: game.i18n.format("CO.damageTraits.badges.dr", { value: b.value }),
          }
        case "drBypassed":
          return {
            kind: b.kind,
            icon: typeIcon || "fa-solid fa-shield",
            label: "✕",
            tooltip: typeLabel ? `${game.i18n.localize("CO.damageTraits.badges.drBypassed")} (${typeLabel})` : game.i18n.localize("CO.damageTraits.badges.drBypassed"),
          }
        case "resistanceBypassed":
          return {
            kind: b.kind,
            icon: typeIcon,
            label: "✕",
            tooltip: typeLabel
              ? `${game.i18n.localize("CO.damageTraits.badges.resistanceBypassed")} (${typeLabel})`
              : game.i18n.localize("CO.damageTraits.badges.resistanceBypassed"),
          }
        case "immunityBypassed":
          return {
            kind: b.kind,
            icon: typeIcon,
            label: "✕",
            tooltip: typeLabel ? `${game.i18n.localize("CO.damageTraits.badges.immunityBypassed")} (${typeLabel})` : game.i18n.localize("CO.damageTraits.badges.immunityBypassed"),
          }
        default:
          return { kind: b.kind, icon: "", label: b.kind, tooltip: "" }
      }
    })
  }

  /**
   * Génère le HTML des badges d'affinité compacts avec icône et infobulle.
   * @param {Array<object>} badges
   * @returns {string}
   */
  static renderAffinityBadgesHTML(badges) {
    return ActionMessageData.formatAffinityBadges(badges)
      .map((b) => {
        const iconHtml = b.icon ? `<i class="${b.icon}"></i>` : ""
        const tooltipAttr = b.tooltip ? `data-tooltip="${foundry.utils.escapeHTML(b.tooltip)}" data-tooltip-direction="UP"` : ""
        return `<span class="affinity-badge affinity-${b.kind}" ${tooltipAttr}>${iconHtml}<span>${b.label}</span></span>`
      })
      .join("")
  }

  /**
   * Recalcule et met à jour l'affichage des dommages et les badges d'affinité d'une ligne cible.
   */
  static refreshRowDamageDisplay(row, message, targetActor, total, multiplier, drChecked, isCritical = false) {
    const dmgDisplay = row.querySelector(".target-damage")
    if (!dmgDisplay) return

    const parts = ActionMessageData.getEffectiveMessageParts(message, total)
    const damageParams = {
      parts,
      defenses: targetActor?.system?.damageDefenses ?? {},
      isCritical,
      actionType: message?.system?.actionType || message?.rolls?.[0]?.options?.actionType || "melee",
      isOpposedOrAuto: Boolean(message?.system?.isOpposedOrAuto || message?.rolls?.[0]?.options?.isOpposedOrAuto),
      spellCritTotal: message?.system?.spellCritTotal ?? message?.rolls?.[0]?.options?.spellCritTotal ?? 0,
      manualMultiplier: multiplier,
      cof2Critical: Boolean(game.system.CONST.rules.cof2Critical),
      minDamageAfterDr: Boolean(game.system.CONST.rules.minDamageAfterDr),
    }
    const result = computeEffectiveDamage({ ...damageParams, applyDr: drChecked })
    ActionMessageData.toggleDrCheckbox(row, isDrRelevant(damageParams))

    const sign = multiplier < 0 ? "+" : "-"
    dmgDisplay.textContent = result.finalDamage === 0 ? "0" : `${sign}${result.finalDamage}`
    dmgDisplay.dataset.multiplier = multiplier

    const badgesEl = row.querySelector(".target-affinity-badges")
    if (badgesEl) {
      badgesEl.innerHTML = ActionMessageData.renderAffinityBadgesHTML(result.badges)
    }
  }

  /**
   * Met à jour l'affichage des dommages d'une cible en tenant compte du multiplicateur, de la RD et de son état coché.
   * @param {HTMLElement} dmgDisplay L'élément `.target-damage`
   * @param {number} total Total brut des dommages
   * @param {number} multiplier Multiplicateur actif (-1, 0, 0.5, 1, 2)
   * @param {boolean} drChecked La case RD est cochée
   * @param {number} targetDr Valeur de RD de la cible
   */
  static updateDamageDisplay(dmgDisplay, total, multiplier, drChecked, targetDr) {
    if (multiplier === 0) {
      dmgDisplay.textContent = "0"
    } else {
      let computed = Math.ceil(Math.abs(total * multiplier))
      const minDmg = game.system?.CONST?.rules?.minDamageAfterDr ? 1 : 0
      if (drChecked && multiplier > 0 && computed > 0) computed = Math.max(minDmg, computed - targetDr)
      dmgDisplay.textContent = computed === 0 ? "0" : multiplier < 0 ? `+${computed}` : `-${computed}`
    }
    dmgDisplay.dataset.multiplier = multiplier
  }

  /**
   * Calcule la valeur de base courante d'une ligne (avant RD) à partir du multiplicateur actif.
   * Utilisé comme valeur initiale lorsqu'on bascule en mode manuel.
   * @param {HTMLElement} row La ligne `.apply-target-row`
   * @param {number} total Total brut des dommages
   * @returns {number} Valeur de base entière (toujours positive)
   */
  static computeCurrentBase(row, total) {
    const activeBtn = row.querySelector(".multiplier-btn.active")
    const mult = activeBtn ? parseFloat(activeBtn.dataset.multiplier) : 1
    return Math.max(0, Math.ceil(Math.abs(total * mult)))
  }

  /**
   * Bascule une ligne de cible en mode manuel : la valeur saisie remplace le total de base,
   * les multiplicateurs sont neutralisés (figés à 1). La RD et le min 1 continuent de s'appliquer.
   * @param {HTMLElement} row La ligne `.apply-target-row`
   * @param {number} base Valeur de base forcée (avant RD)
   */
  static enterManualMode(row, base) {
    // Mémorise le multiplicateur auto courant pour pouvoir le restaurer à la sortie
    const activeBtn = row.querySelector(".multiplier-btn.active")
    if (activeBtn) row.dataset.autoMultiplier = activeBtn.dataset.multiplier
    row.classList.add("manual")
    row.dataset.forcedDamage = base
    const editBtn = row.querySelector(".force-damage-btn")
    if (editBtn) {
      editBtn.classList.add("active")
      editBtn.dataset.tooltip = game.i18n.localize("CO.ui.editDamageActive")
    }
    row.querySelectorAll(".multiplier-btn").forEach((b) => {
      b.classList.remove("active")
      b.classList.add("disabled")
    })
    // La valeur forcée n'a pas de type : les affinités ne s'y appliquent pas
    const badgesEl = row.querySelector(".target-affinity-badges")
    if (badgesEl) badgesEl.innerHTML = ""
    const span = row.querySelector(".target-damage")
    const drChecked = row.querySelector(".target-dr")?.checked ?? true
    const targetDr = parseInt(row.dataset.targetDr) || 0
    // Seule la RD globale s'applique à une valeur forcée
    ActionMessageData.toggleDrCheckbox(row, targetDr > 0)
    if (span) ActionMessageData.updateDamageDisplay(span, base, 1, drChecked, targetDr)
  }

  /**
   * Revient au mode automatique : réactive les multiplicateurs et recalcule l'affichage.
   * @param {HTMLElement} row La ligne `.apply-target-row`
   * @param {number} total Total brut des dommages
   * @param {ChatMessage} message Le message de dommages, qui porte les composantes typées
   */
  static exitManualMode(row, total, message) {
    row.classList.remove("manual")
    delete row.dataset.forcedDamage
    const editBtn = row.querySelector(".force-damage-btn")
    if (editBtn) {
      editBtn.classList.remove("active")
      editBtn.dataset.tooltip = game.i18n.localize("CO.ui.editDamage")
    }
    const prev = row.dataset.autoMultiplier !== undefined ? parseFloat(row.dataset.autoMultiplier) : 1
    delete row.dataset.autoMultiplier
    row.querySelectorAll(".multiplier-btn").forEach((b) => {
      b.classList.remove("disabled")
      b.classList.toggle("active", parseFloat(b.dataset.multiplier) === prev)
    })
    const drChecked = row.querySelector(".target-dr")?.checked ?? true
    const critChecked = row.querySelector(".target-crit")?.checked ?? false
    const targetActor = row.dataset.targetUuid ? fromUuidSync(row.dataset.targetUuid) : null
    ActionMessageData.refreshRowDamageDisplay(row, message, targetActor, total, prev, drChecked, critChecked)
  }

  /**
   * Ouvre un champ de saisie en ligne pour forcer la valeur de base des dommages d'une cible.
   * @param {HTMLElement} row La ligne `.apply-target-row`
   */
  static openForcedDamageEditor(row) {
    const span = row.querySelector(".target-damage")
    if (!span || row.querySelector(".target-damage-input")) return
    const current = parseInt(row.dataset.forcedDamage) || 0
    const input = document.createElement("input")
    input.type = "number"
    input.min = "0"
    input.classList.add("target-damage-input")
    input.value = current
    span.style.display = "none"
    span.after(input)
    input.focus()
    input.select()

    const commit = () => {
      let val = parseInt(input.value)
      if (isNaN(val) || val < 0) val = 0
      row.dataset.forcedDamage = val
      const drChecked = row.querySelector(".target-dr")?.checked ?? true
      const targetDr = parseInt(row.dataset.targetDr) || 0
      ActionMessageData.updateDamageDisplay(span, val, 1, drChecked, targetDr)
      input.remove()
      span.style.display = ""
    }
    input.addEventListener("blur", commit)
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault()
        input.blur()
      } else if (event.key === "Escape") {
        event.preventDefault()
        input.remove()
        span.style.display = ""
      }
    })
  }

  /**
   * Câble l'icône "forcer la valeur" et la réouverture de l'éditeur au clic sur la valeur, pour une ligne.
   * @param {HTMLElement} row La ligne `.apply-target-row`
   * @param {number} total Total brut des dommages
   * @param {ChatMessage} message Le message de dommages, qui porte les composantes typées
   */
  static setupForceDamage(row, total, message) {
    const editBtn = row.querySelector(".force-damage-btn")
    if (editBtn) {
      editBtn.addEventListener("click", (event) => {
        event.preventDefault()
        if (row.classList.contains("manual")) {
          ActionMessageData.exitManualMode(row, total, message)
        } else {
          const base = ActionMessageData.computeCurrentBase(row, total)
          ActionMessageData.enterManualMode(row, base)
          ActionMessageData.openForcedDamageEditor(row)
        }
      })
    }
    const span = row.querySelector(".target-damage")
    if (span) {
      span.addEventListener("click", (event) => {
        if (!row.classList.contains("manual")) return
        event.preventDefault()
        ActionMessageData.openForcedDamageEditor(row)
      })
    }
  }

  /**
   * Reconstruit la liste des tokens sélectionnés (controlled) sur le canvas
   * @param {HTMLElement} targetList Conteneur de la liste des cibles
   * @param {number} total Montant total de dommages
   */
  _rebuildSelectedTargets(targetList, total) {
    // Supprimer les anciennes cibles "selected"
    targetList.querySelectorAll('.apply-target-row[data-source="selected"]').forEach((row) => row.remove())
    // Masquer les cibles "targeted"
    targetList.querySelectorAll('.apply-target-row[data-source="targeted"]').forEach((row) => (row.style.display = "none"))

    const targets = canvas.tokens?.controlled ?? []
    if (targets.length === 0) {
      const emptyRow = document.createElement("div")
      emptyRow.classList.add("apply-target-row", "apply-empty-row")
      emptyRow.dataset.source = "selected"
      emptyRow.innerHTML = `<span class="target-name empty-message">${game.i18n.localize("CO.notif.warningApplyDamageNoTarget")}</span>`
      targetList.appendChild(emptyRow)
      return
    }

    for (const target of targets) {
      const actor = target.actor
      if (!actor) continue
      const row = document.createElement("div")
      row.classList.add("apply-target-row")
      row.dataset.targetUuid = actor.uuid
      row.dataset.source = "selected"
      const targetDr = actor.system?.combat?.dr?.value ?? 0
      row.dataset.targetDr = targetDr

      const img = target.document?.texture?.src ?? actor.img
      const drLabel = game.i18n.localize("CO.ui.dr")
      const drTooltip = game.i18n.localize("CO.ui.drText")
      const cof2Critical = Boolean(game.system.CONST.rules.cof2Critical)
      row.innerHTML = `
        <div class="target-info">
          ${img ? `<img class="target-portrait" src="${img}" alt="${actor.name}" height="28" width="28" />` : ""}
          <span class="target-name">${actor.name}</span>
          <span class="target-damage" data-multiplier="1">-${total}</span>
          <button type="button" class="force-damage-btn" data-tooltip="${game.i18n.localize("CO.ui.editDamage")}" data-tooltip-direction="UP"><i class="fa-solid fa-pen"></i></button>
        </div>
        <div class="target-affinity-badges"></div>
        <div class="target-controls">
          <div class="damage-multipliers">
            ${
              cof2Critical
                ? `<label class="target-crit-label" data-tooltip="${game.i18n.localize("CO.damageTraits.badges.critical")}" data-tooltip-direction="UP">Crit <input type="checkbox" class="target-crit" /></label>`
                : ""
            }
            <label class="target-dr-label" data-tooltip="${drTooltip}" data-tooltip-direction="UP">
              ${drLabel}
              <input type="checkbox" class="target-dr" checked />
            </label>
            <button type="button" class="multiplier-btn btn-heal" data-multiplier="-1" data-tooltip="${game.i18n.localize("CO.ui.applyHealing")}" data-tooltip-direction="DOWN"><i class="fa-solid fa-heart"></i></button>
            <button type="button" class="multiplier-btn" data-multiplier="0" data-tooltip="${game.i18n.localize("CO.ui.noDamage")}" data-tooltip-direction="DOWN">0</button>
            <button type="button" class="multiplier-btn" data-multiplier="0.5" data-tooltip="${game.i18n.localize("CO.ui.applyHalfDamage")}" data-tooltip-direction="DOWN">x&frac12;</button>
            <button type="button" class="multiplier-btn active" data-multiplier="1" data-tooltip="${game.i18n.localize("CO.ui.applyDamage")}" data-tooltip-direction="DOWN">x1</button>
            <button type="button" class="multiplier-btn" data-multiplier="2" data-tooltip="${game.i18n.localize("CO.ui.applyDoubleDamage")}" data-tooltip-direction="DOWN">x2</button>
          </div>
        </div>
      `
      targetList.appendChild(row)
      ActionMessageData.refreshRowDamageDisplay(row, this.parent, actor, total, 1, true, false)

      // Ajouter les listeners de multiplicateur, critique et de RD pour les nouvelles lignes
      row.querySelectorAll(".multiplier-btn").forEach((btn) => {
        btn.addEventListener("click", (event) => {
          event.preventDefault()
          // En mode manuel, les multiplicateurs sont inertes
          if (row.classList.contains("manual")) return
          row.querySelectorAll(".multiplier-btn").forEach((b) => b.classList.remove("active"))
          btn.classList.add("active")
          const multiplier = parseFloat(btn.dataset.multiplier)
          const drCheckbox = row.querySelector(".target-dr")
          const drChecked = drCheckbox?.checked ?? true
          const critChecked = row.querySelector(".target-crit")?.checked ?? false
          ActionMessageData.refreshRowDamageDisplay(row, this.parent, actor, total, multiplier, drChecked, critChecked)
        })
      })

      const critCheckbox = row.querySelector(".target-crit")
      if (critCheckbox) {
        critCheckbox.addEventListener("change", () => {
          if (row.classList.contains("manual")) return
          const activeBtn = row.querySelector(".multiplier-btn.active")
          const multiplier = activeBtn ? parseFloat(activeBtn.dataset.multiplier) : 1
          const drChecked = row.querySelector(".target-dr")?.checked ?? true
          ActionMessageData.refreshRowDamageDisplay(row, this.parent, actor, total, multiplier, drChecked, critCheckbox.checked)
        })
      }

      const drCheckbox = row.querySelector(".target-dr")
      if (drCheckbox) {
        drCheckbox.addEventListener("change", () => {
          const dmgDisplay = row.querySelector(".target-damage")
          if (!dmgDisplay) return
          // En mode manuel : base = valeur forcée, multiplicateur figé à 1
          if (row.classList.contains("manual")) {
            const base = parseInt(row.dataset.forcedDamage) || 0
            ActionMessageData.updateDamageDisplay(dmgDisplay, base, 1, drCheckbox.checked, targetDr)
            return
          }
          const activeBtn = row.querySelector(".multiplier-btn.active")
          const multiplier = activeBtn ? parseFloat(activeBtn.dataset.multiplier) : 1
          const critChecked = row.querySelector(".target-crit")?.checked ?? false
          ActionMessageData.refreshRowDamageDisplay(row, this.parent, actor, total, multiplier, drCheckbox.checked, critChecked)
        })
      }

      // Icône "forcer la valeur"
      ActionMessageData.setupForceDamage(row, total, this.parent)
    }
  }
}
