import CustomEffectData from "./schemas/custom-effect.mjs"
import Utils from "../helpers/utils.mjs"
import { expandGroupTargets, mergeDamageDefenses } from "../helpers/damage-rules.mjs"

export default class ActorData extends foundry.abstract.TypeDataModel {
  static defineSchema() {
    const fields = foundry.data.fields

    const schema = {}

    schema.currentEffects = new fields.ArrayField(new fields.EmbeddedDataField(CustomEffectData))
    schema.damageTraits = new fields.SchemaField({
      resistances: new fields.SchemaField({
        values: new fields.SetField(new fields.StringField({ required: false, blank: true })),
        bypasses: new fields.SetField(new fields.StringField({ required: false, blank: true })),
        bypassesByGroup: new fields.ObjectField({ initial: () => ({}) }),
        custom: new fields.StringField({ required: false, blank: true, initial: "" }),
      }),
      immunities: new fields.SchemaField({
        values: new fields.SetField(new fields.StringField({ required: false, blank: true })),
        bypasses: new fields.SetField(new fields.StringField({ required: false, blank: true })),
        bypassesByGroup: new fields.ObjectField({ initial: () => ({}) }),
        custom: new fields.StringField({ required: false, blank: true, initial: "" }),
      }),
      vulnerabilities: new fields.SchemaField({
        values: new fields.SetField(new fields.StringField({ required: false, blank: true })),
        custom: new fields.StringField({ required: false, blank: true, initial: "" }),
      }),
    })
    return schema
  }

  /** @override */
  prepareDerivedData() {
    this.slug = this.parent.name.slugify({ strict: true })
  }

  /**
   * Retrieves an array of ability modifiers from various sources associated with the character.
   *
   * @returns {Array} An array of ability modifiers.
   */
  get abilityModifiers() {
    return this._getModifiers(SYSTEM.MODIFIERS_SUBTYPE.ability.id)
  }

  /**
   * Gets the resource modifiers for the character.
   *
   * @returns {Array} An array of resource modifiers.
   */
  get resourceModifiers() {
    return this._getModifiers(SYSTEM.MODIFIERS_SUBTYPE.resource.id)
  }

  /**
   * Retrieves the state modifiers for the character.
   *
   * @returns {Array} An array of state modifiers.
   */
  get stateModifiers() {
    return this._getModifiers(SYSTEM.MODIFIERS_SUBTYPE.state.id)
  }

  /**
   * Retrieves the bonusDice modifiers for the character.
   *
   * @returns {Array} An array of state modifiers.
   */
  get bonusDiceModifiers() {
    return this._getModifiers(SYSTEM.MODIFIERS_SUBTYPE.bonusDice.id)
  }

  /**
   * Retrieves the malusDice modifiers for the character.
   *
   * @returns {Array} An array of state modifiers.
   */
  get malusDiceModifiers() {
    return this._getModifiers(SYSTEM.MODIFIERS_SUBTYPE.malusDice.id)
  }

  /**
   * Retrieves an array of combat modifiers from various sources associated with the character.
   *
   * @returns {Array} An array of combat modifiers.
   */
  get combatModifiers() {
    return this._getModifiers(SYSTEM.MODIFIERS_SUBTYPE.combat.id)
  }

  /**
   * Retrieves the attribute modifiers for the character.
   *
   * @returns {Array} An array of attribute modifiers.
   */
  get attributeModifiers() {
    return this._getModifiers(SYSTEM.MODIFIERS_SUBTYPE.attribute.id)
  }

  /**
   * Retrieves the skill modifiers for the character.
   *
   * @returns {Array} An array of skill modifiers.
   */
  get skillModifiers() {
    return this._getModifiers(SYSTEM.MODIFIERS_SUBTYPE.skill.id)
  }

  /**
   * Récupère les modificateurs de réduction des dommages typée (`damageReduction`).
   *
   * @returns {Array}
   */
  get damageReductionModifiers() {
    return this._getModifiers(SYSTEM.MODIFIERS_SUBTYPE.damageReduction.id)
  }

  /**
   * Récupère les modificateurs de résistance aux dommages (`damageResistance`).
   *
   * @returns {Array}
   */
  get damageResistanceModifiers() {
    return this._getModifiers(SYSTEM.MODIFIERS_SUBTYPE.damageResistance.id)
  }

  /**
   * Récupère les modificateurs d'immunité aux dommages (`damageImmunity`).
   *
   * @returns {Array}
   */
  get damageImmunityModifiers() {
    return this._getModifiers(SYSTEM.MODIFIERS_SUBTYPE.damageImmunity.id)
  }

  /**
   * Récupère les modificateurs de vulnérabilité aux dommages (`damageVulnerability`).
   *
   * @returns {Array}
   */
  get damageVulnerabilityModifiers() {
    return this._getModifiers(SYSTEM.MODIFIERS_SUBTYPE.damageVulnerability.id)
  }

  /**
   * Retourne les défenses aux dommages fusionnées (RD globale `combat.dr`, RD par type,
   * résistances, immunités, vulnérabilités et modificateurs actifs incluant le pont `poisonImmunity`).
   *
   * @returns {object}
   */
  get damageDefenses() {
    const dr = this.combat?.dr
    const traits = this.damageTraits
    const hasPoisonImmunityState = this.stateModifiers.some((m) => m.target === SYSTEM.MODIFIERS_TARGET.poisonImmunity.id)
    const hasDiseaseImmunityState = this.stateModifiers.some((m) => m.target === SYSTEM.MODIFIERS_TARGET.diseaseImmunity.id)

    const reductions = this.damageReductionModifiers.map((m) => ({
      target: m.target,
      value: m.evaluate(this.parent),
    }))

    return mergeDamageDefenses({
      globalDr: dr?.value ?? 0,
      drByType: dr?.byType ?? {},
      drBypasses: dr?.bypasses ?? [],
      drBypassesByGroup: dr?.bypassesByGroup ?? {},
      stackTypedDr: dr?.stackTyped ?? true,
      resistances: traits?.resistances?.values ?? [],
      resistanceBypasses: traits?.resistances?.bypasses ?? [],
      resistanceBypassesByGroup: traits?.resistances?.bypassesByGroup ?? {},
      immunities: traits?.immunities?.values ?? [],
      immunityBypasses: traits?.immunities?.bypasses ?? [],
      immunityBypassesByGroup: traits?.immunities?.bypassesByGroup ?? {},
      vulnerabilities: traits?.vulnerabilities?.values ?? [],
      modifiers: {
        reductions,
        resistances: this.damageResistanceModifiers.map((m) => m.target),
        immunities: this.damageImmunityModifiers.map((m) => m.target),
        vulnerabilities: this.damageVulnerabilityModifiers.map((m) => m.target),
        hasPoisonImmunityState,
        hasDiseaseImmunityState,
      },
      groups: {
        physical: SYSTEM.DAMAGE_GROUPS.physical.types,
        elemental: SYSTEM.DAMAGE_GROUPS.elemental.types,
        special: SYSTEM.DAMAGE_GROUPS.special.types,
      },
    })
  }

  /**
   * Résout la liste des sources de défenses provenant des items et effets actifs (lecture seule dans l'UI).
   *
   * @returns {{ reductions: Record<string, Array<{ source: string, value: number }>>, resistances: Record<string, string[]>, immunities: Record<string, string[]>, vulnerabilities: Record<string, string[]> }}
   */
  getDamageDefenseSources() {
    const groups = {
      physical: SYSTEM.DAMAGE_GROUPS.physical.types,
      elemental: SYSTEM.DAMAGE_GROUPS.elemental.types,
    }
    const resolveSourceName = (modifier) => {
      const id = modifier.source ? foundry.utils.parseUuid(modifier.source)?.id : null
      const item = id ? this.parent?.items?.get(id) : null
      if (item) return item.name
      if (modifier.parent?.name) return modifier.parent.name
      return game.i18n.localize("CO.ui.other")
    }

    const reductions = {}
    for (const mod of this.damageReductionModifiers) {
      const value = Number(mod.evaluate(this.parent)) || 0
      if (value <= 0) continue
      const source = resolveSourceName(mod)
      for (const target of expandGroupTargets([mod.target], groups)) {
        if (!reductions[target]) reductions[target] = []
        reductions[target].push({ source, value })
      }
    }

    const collectSetSources = (modifiersList) => {
      const map = {}
      for (const mod of modifiersList) {
        const source = resolveSourceName(mod)
        for (const target of expandGroupTargets([mod.target], groups)) {
          if (!map[target]) map[target] = []
          if (!map[target].includes(source)) map[target].push(source)
        }
      }
      return map
    }

    const resistances = collectSetSources(this.damageResistanceModifiers)
    const immunities = collectSetSources(this.damageImmunityModifiers)
    const vulnerabilities = collectSetSources(this.damageVulnerabilityModifiers)

    for (const mod of this.stateModifiers) {
      if (mod.target === SYSTEM.MODIFIERS_TARGET.poisonImmunity.id) {
        const source = resolveSourceName(mod)
        if (!immunities.poison) immunities.poison = []
        if (!immunities.poison.includes(source)) immunities.poison.push(source)
      } else if (mod.target === SYSTEM.MODIFIERS_TARGET.diseaseImmunity.id) {
        const source = resolveSourceName(mod)
        if (!immunities.disease) immunities.disease = []
        if (!immunities.disease.includes(source)) immunities.disease.push(source)
      }
    }

    return { reductions, resistances, immunities, vulnerabilities }
  }

  /**
   * Retrieves an array of modifiers from various sources
   *
   * For character : the sources include features, profiles, capacities, and equipment.
   * For encounter : the sources include capacities, and equipment.
   *
   * Each source is checked for enabled modifiers of the specified type and subtype.
   * Only modifiers of applyOn self or both should be considered.
   * For features and profiles, the modifiers are in the item
   * for capacities and equipment, the modifiers are in the actions
   *
   * @param {string} subtype The subtype of the modifier.
   * @returns {Array} An array of modifiers.
   */
  _getModifiers(subtype) {
    const sources = this.parent.type === "character" ? ["features", "profiles", "capacities", "equipments"] : ["capacities", "equipments"]
    let modifiersArray = []

    sources.forEach((source) => {
      let items = this.parent[source]
      if (items) {
        let allModifiers = items
          .reduce((mods, item) => mods.concat(item.modifiers), [])
          .filter((m) => m.subtype === subtype && (m.apply === SYSTEM.MODIFIERS_APPLY.self.id || m.apply === SYSTEM.MODIFIERS_APPLY.both.id))
        modifiersArray.push(...allModifiers)
      }
    })

    // Prise en compte des customEffects en cours
    // Les modifiers ont déjà été filtrés selon `apply` à la création de l'effet
    // (Resolver#_createCustomEffect) en fonction de la cible réelle : ne pas re-filtrer ici.
    if (this.currentEffects.length > 0) {
      for (const effect of this.currentEffects) {
        if (effect.modifiers.length > 0) {
          modifiersArray.push(...effect.modifiers.filter((m) => m.subtype === subtype))
        }
      }
    }

    return modifiersArray
  }

  /**
   * Return the total modifier and the tooltip for the given target and an array of modifiers.
   * @param {Array} modifiers An array of modifier objects.
   * @param {SYSTEM.MODIFIERS.MODIFIER_TARGET} target The target for which the modifiers are filtered.
   * @param {boolean} withDice Raw dice value can't be reduce, use a different methode
   **/
  computeTotalModifiersByTarget(modifiers, target, withDice = false) {
    if (!modifiers) return { total: 0, tooltip: "" }
    let modifiersByTarget = modifiers.filter((m) => m.target === target)

    // Ajout des modifiers qui affecte toutes les cibles
    // Attention on utilise "toutes les cibles uniquement sur un jet de competence ou une Caractéristique ! sinon on va le compter aussi pour le combat etc et on va doubler les bonus apres..."
    // Les modifiers de sous-type skill sont exclus car ils sont traités par COActor.getSkillBonuses
    if (Object.keys(SYSTEM.ABILITIES).includes(target)) {
      modifiersByTarget.push(...modifiers.filter((m) => m.target === SYSTEM.MODIFIERS_TARGET.all.id && m.subtype !== SYSTEM.MODIFIERS_SUBTYPE.skill.id))
    }

    let total = 0
    if (modifiersByTarget && modifiersByTarget.length > 0) {
      let evaluatedModifiers = modifiersByTarget.map((m) => m.evaluate(this.parent, withDice))
      total = withDice ? Utils.joinFormulaTerms(evaluatedModifiers) : evaluatedModifiers.reduce((acc, curr) => acc + curr, 0)
    }

    let tooltip = ""
    for (const modifier of modifiersByTarget) {
      let partialTooltip = modifier.getTooltip(this.parent, withDice)
      if (partialTooltip !== null) tooltip += partialTooltip
    }

    return { total: total, tooltip: tooltip }
  }

  /**
   * Infobulle des bonus d'une valeur de combat : une ligne par état actif qui la modifie, puis le reste sous « Bonus ».
   * @param {string} key Clé de la valeur : melee, ranged, magic, init, def…
   * @param {number} bonuses Somme des bonus de la fiche et des états.
   * @returns {string}
   */
  getCombatBonusesTooltip(key, bonuses) {
    const path = `system.combat.${key}.bonuses.effects`
    let tooltip = ""
    let remaining = bonuses
    for (const effect of this.parent.appliedEffects) {
      const value = effect.system.changes.reduce((total, change) => (change.key === path && change.type === "add" ? total + (Number(change.value) || 0) : total), 0)
      tooltip += Utils.getTooltip(foundry.utils.escapeHTML(effect.name), value)
      remaining -= value
    }
    return tooltip + Utils.getTooltip("Bonus", remaining)
  }

  /**
   * Checks if there are any bonus dice modifiers for a given attack type.
   *
   * @param {string} attackType The type of attack to check for bonus dice modifiers.
   * @returns {boolean} - Returns true if there are bonus dice modifiers for the given attack type, otherwise false.
   */
  hasBonusDiceForAttack(attackType) {
    if (!attackType) return false
    const target = attackType === "magical" ? "magic" : attackType
    const modifiers = this.bonusDiceModifiers.filter((m) => m.target === target)
    return modifiers.length > 0
  }

  /**
   * Checks if there are any malus dice modifiers for a given attack type.
   *
   * @param {string} attackType The type of attack to check for malus dice modifiers.
   * @returns {boolean} - Returns true if there are malus dice modifiers for the given attack type, otherwise false.
   */
  hasMalusDiceForAttack(attackType) {
    if (!attackType) return false
    const target = attackType === "magical" ? "magic" : attackType
    const modifiers = this.malusDiceModifiers.filter((m) => m.target === target)
    return modifiers.length > 0
  }

  /**
   * Determines whether the current temporary damage (tempDm) exceeds the current hit points (hp).
   *
   * @returns {boolean} True if the temporary damage is greater than the current hit points, otherwise false.
   */
  get isTempDmSuperiorToCurrentHp() {
    return this.attributes.tempDm > this.attributes.hp.value
  }
}
