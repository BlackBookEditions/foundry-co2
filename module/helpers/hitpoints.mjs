import { computeEffectiveDamage, normalizeDamageParts } from "./damage-rules.mjs"

export default class Hitpoints {
  static async applyToTargets({
    fromActor,
    source,
    type,
    amount,
    drChecked,
    tempDamage,
    damageParts = null,
    damageType = "",
    isCritical = false,
    actionType = "melee",
    isOpposedOrAuto = false,
    spellCritTotal = 0,
    cof2Critical = Boolean(game.system.CONST.rules.cof2Critical),
    minDamageAfterDr = Boolean(game.system.CONST.rules.minDamageAfterDr),
    manualMultiplier = null,
  } = {}) {
    const targets = [...game.user.targets]
    if (targets.length === 0) {
      ui.notifications.warn(game.i18n.localize("CO.notif.warningApplyDamageNoTarget"))
      return
    }
    for (const target of targets) {
      await Hitpoints.applyToSingleTarget({
        targetActor: target.actor,
        fromActor,
        source,
        type,
        amount,
        drChecked,
        tempDamage,
        damageParts,
        damageType,
        isCritical,
        actionType,
        isOpposedOrAuto,
        spellCritTotal,
        cof2Critical,
        minDamageAfterDr,
        manualMultiplier,
      })
    }
  }

  static async applyToSingleTarget({
    targetActor,
    fromActor,
    source,
    type,
    amount,
    drChecked,
    tempDamage,
    damageParts = null,
    damageType = "",
    isCritical = false,
    actionType = "melee",
    isOpposedOrAuto = false,
    spellCritTotal = 0,
    cof2Critical = Boolean(game.system.CONST.rules.cof2Critical),
    minDamageAfterDr = Boolean(game.system.CONST.rules.minDamageAfterDr),
    manualMultiplier = null,
  } = {}) {
    if (!targetActor) return
    const sourceActor = game.actors.get(fromActor)
    const sourceActorName = sourceActor?.name ?? ""

    const currentHp = targetActor.system.attributes.hp.value
    const currentMaxHp = targetActor.system.attributes.hp.max
    const currentTempDamage = targetActor.system.attributes.tempDm

    let finalAmount = amount
    // Dommages
    if (type === "full" || type === "half" || type === "double") {
      const effectiveMultiplier = manualMultiplier !== null && manualMultiplier !== undefined ? manualMultiplier : type === "half" ? 0.5 : type === "double" ? 2 : 1
      const parts = normalizeDamageParts({
        parts: damageParts,
        fallbackTotal: amount,
        fallbackType: damageType,
      })
      const computed = computeEffectiveDamage({
        parts,
        defenses: targetActor.system.damageDefenses,
        isCritical,
        actionType,
        isOpposedOrAuto,
        spellCritTotal,
        manualMultiplier: effectiveMultiplier,
        applyDr: Boolean(drChecked),
        cof2Critical,
        minDamageAfterDr,
      })
      finalAmount = computed.finalDamage
      if (finalAmount <= 0) return

      if (tempDamage) {
        const targetFor = targetActor.system.abilities.for.value
        const amountTempDamage = Math.max(1, finalAmount - targetFor)
        let newTempDamage = Math.min(currentTempDamage + amountTempDamage, currentMaxHp)
        if (game.user.isGM) await targetActor.update({ "system.attributes.tempDm": newTempDamage })
        else if (game.settings.get("co2", "allowPlayersToModifyTargets"))
          await game.users.activeGM.query("co2.actorDamageSingleTarget", {
            fromActor: sourceActorName,
            fromSource: source,
            targetUuid: targetActor.uuid,
            damageAmount: finalAmount,
            isTemporaryDamage: true,
            ignoreDR: !drChecked,
            alreadyComputed: true,
          })
      } else {
        const newHp = Math.max(0, currentHp - finalAmount)
        if (game.user.isGM) await targetActor.update({ "system.attributes.hp.value": newHp })
        else if (game.settings.get("co2", "allowPlayersToModifyTargets"))
          await game.users.activeGM.query("co2.actorDamageSingleTarget", {
            fromActor: sourceActorName,
            fromSource: source,
            targetUuid: targetActor.uuid,
            damageAmount: finalAmount,
            isTemporaryDamage: false,
            ignoreDR: !drChecked,
            alreadyComputed: true,
          })
      }
    }
    // Soins
    else {
      const parts = normalizeDamageParts({
        parts: damageParts,
        fallbackTotal: amount,
        fallbackType: damageType,
      })
      finalAmount = computeEffectiveDamage({
        parts,
        isCritical,
        actionType,
        isOpposedOrAuto,
        spellCritTotal,
        manualMultiplier: -1,
        applyDr: false,
        cof2Critical,
      }).finalDamage
      if (finalAmount <= 0) return

      if (tempDamage) {
        const targetFor = targetActor.system.abilities.for.value
        const amountTempDamage = Math.max(0, finalAmount - targetFor)
        let newTempDamage = Math.max(currentTempDamage - amountTempDamage, 0)
        if (game.user.isGM) await targetActor.update({ "system.attributes.tempDm": newTempDamage })
        else if (game.settings.get("co2", "allowPlayersToModifyTargets"))
          await game.users.activeGM.query("co2.actorHealSingleTarget", {
            fromActor: sourceActorName,
            fromSource: source,
            targetUuid: targetActor.uuid,
            healAmount: finalAmount,
            isTemporaryHeal: true,
            ignoreDR: true,
          })
      } else {
        const newHp = Math.min(currentHp + finalAmount, currentMaxHp)
        if (game.user.isGM) await targetActor.update({ "system.attributes.hp.value": newHp })
        else if (game.settings.get("co2", "allowPlayersToModifyTargets"))
          await game.users.activeGM.query("co2.actorHealSingleTarget", {
            fromActor: sourceActorName,
            fromSource: source,
            targetUuid: targetActor.uuid,
            healAmount: finalAmount,
            isTemporaryHeal: false,
            ignoreDR: true,
          })
      }
    }
  }
}
