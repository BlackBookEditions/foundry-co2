import { SYSTEM } from "../config/system.mjs"
import { BaseValue, DamageReductionValue } from "./schemas/base-value.mjs"
import { AbilityValue } from "./schemas/ability-value.mjs"
import ActorData from "./actor.mjs"
import Utils from "../helpers/utils.mjs"
import { computeProfileHp } from "../helpers/hp-rules.mjs"
import CoChat from "../chat.mjs"

import DefaultConfiguration from "../config/configuration.mjs"
import { Modifier } from "./schemas/modifier.mjs"
export default class CharacterData extends ActorData {
  /** @override */
  static LOCALIZATION_PREFIXES = ["CO.Character"]

  static defineSchema() {
    const fields = foundry.data.fields
    const requiredInteger = { required: true, nullable: false, integer: true }
    const schema = {}

    schema.abilities = new fields.SchemaField(
      Object.values(SYSTEM.ABILITIES).reduce((obj, ability) => {
        obj[ability.id] = new fields.EmbeddedDataField(AbilityValue, { label: ability.label, nullable: false })
        return obj
      }, {}),
    )

    schema.attributes = new fields.SchemaField({
      movement: new fields.EmbeddedDataField(BaseValue, {
        label: "CO.label.long.movement",
        nullable: false,
        initial: { base: 10, unit: "m", bonuses: { sheet: 0, effects: 0 } },
      }),
      level: new fields.NumberField({ ...requiredInteger, initial: 1, min: 0 }),
      encumbrance: new fields.SchemaField({
        value: new fields.NumberField({ ...requiredInteger, initial: 0 }),
        encumbered: new fields.BooleanField({
          required: true,
          initial: false,
        }),
      }),
      hp: new fields.SchemaField(
        {
          base: new fields.NumberField({ ...requiredInteger, initial: 0 }),
          value: new fields.NumberField({ ...requiredInteger, initial: 0 }),
          temp: new fields.NumberField({
            required: true,
            nullable: true,
            initial: null,
            integer: true,
          }),
          max: new fields.NumberField({ ...requiredInteger, initial: 0 }),
          tempmax: new fields.NumberField({
            required: true,
            nullable: true,
            initial: null,
            integer: true,
          }),
          bonuses: new fields.SchemaField({
            sheet: new fields.NumberField({ ...requiredInteger, initial: 0 }),
            effects: new fields.NumberField({ ...requiredInteger, initial: 0 }),
          }),
        },
        { label: "CO.label.long.hp", nullable: false },
      ),
      xp: new fields.SchemaField(
        {
          max: new fields.NumberField({ ...requiredInteger, initial: 0 }),
        },
        { label: "CO.label.long.xp", required: true, nullable: false },
      ),
      recovery: new fields.SchemaField({
        dice: new fields.StringField({ required: true, blank: true }),
      }),
      tempDm: new fields.NumberField({ ...requiredInteger, initial: 0, min: 0 }),
    })

    schema.combat = new fields.SchemaField(
      Object.values(SYSTEM.COMBAT).reduce((obj, combat) => {
        const initial = {
          base: 0,
          ability: combat.ability,
          bonuses: {
            sheet: 0,
            effects: 0,
          },
        }
        if (combat.id === SYSTEM.COMBAT.dr.id) {
          obj[combat.id] = new fields.EmbeddedDataField(DamageReductionValue, { label: combat.label, nullable: false })
          return obj
        }
        obj[combat.id] = new fields.EmbeddedDataField(BaseValue, { label: combat.label, nullable: false, initial: initial })
        return obj
      }, {}),
    )

    schema.resources = new fields.SchemaField(
      Object.values(SYSTEM.RESOURCES).reduce((obj, resource) => {
        const initial = {
          base: 0,
          ability: resource.ability,
          bonuses: {
            sheet: 0,
            effects: 0,
          },
        }
        obj[resource.id] = new fields.EmbeddedDataField(BaseValue, { label: resource.label, nullable: false, initial: initial })
        return obj
      }, {}),
    )

    schema.details = new fields.SchemaField({
      biography: new fields.SchemaField({
        private: new fields.HTMLField(),
        public: new fields.HTMLField(),
      }),
      appearance: new fields.SchemaField({
        private: new fields.HTMLField(),
        public: new fields.HTMLField(),
      }),
      notes: new fields.SchemaField({
        private: new fields.HTMLField(),
        public: new fields.HTMLField(),
      }),
      size: new fields.StringField({
        required: false,
        nullable: true,
        initial: "medium",
      }),
      languages: new fields.ArrayField(new fields.StringField()),
    })

    // Currencies
    const currencyField = (label) => {
      const schema = {
        value: new fields.NumberField({ required: true, nullable: false, initial: 0, integer: true }),
      }
      return new fields.SchemaField(schema, { label })
    }

    schema.wealth = new fields.SchemaField(
      Object.values(SYSTEM.CURRENCY).reduce((obj, currency) => {
        obj[currency.id] = currencyField(currency.label)
        return obj
      }, {}),
    )

    // Permet de stocker l'ancienne distance de visibilité avant de passer en vision nocturne ou autre, de façon à revenir dessus si on l'enleve (cf fix#141)
    schema.oldDistanceView = new fields.NumberField({ required: true, nullable: false, initial: 0, integer: true, min: 0 })

    // Points de capacités dépensés ailleurs que dans les capacités : pour apprendre une langue, ou éventuel point orphelin
    schema.otherCapacitiesPointsSpent = new fields.NumberField({ required: true, nullable: false, initial: 0, integer: true, min: 0 })

    // UUID des Rencontres-Compagnons dont ce Personnage est le maitre
    schema.companions = new fields.ArrayField(new fields.DocumentUUIDField({ type: "Actor" }))

    return foundry.utils.mergeObject(super.defineSchema(), schema)
  }

  /** @inheritDoc */
  async _preCreate(data, options, user) {
    const allowed = await super._preCreate(data, options, user)
    if (allowed === false) return false

    const updates = {
      prototypeToken: {
        actorLink: true,
        disposition: CONST.TOKEN_DISPOSITIONS.FRIENDLY,
        sight: {
          enabled: true,
          visionMode: "basic",
        },
      },
    }

    const stats = this.parent._stats

    // Pour un acteur non dupliqué, non provenant d'un compendium et non exporté
    if (!stats.duplicateSource && !stats.compendiumSource && !stats.exportSource) {
      // Image par défaut
      if (!foundry.utils.hasProperty(data, "img")) {
        if (SYSTEM.ACTOR_ICONS[this.parent.type]) {
          const img = SYSTEM.ACTOR_ICONS[this.parent.type]
          if (img) updates.img = img
        }
      }

      const sizemodifier = SYSTEM.TOKEN_SIZE[this.details.size]
      // Configuration du prototype token : size et scale
      foundry.utils.mergeObject(updates.prototypeToken, {
        width: sizemodifier.size,
        height: sizemodifier.size,
        texture: {
          scaleX: sizemodifier.scale,
          scaleY: sizemodifier.scale,
        },
      })

      // Objets de départ déclarés par un module de contenu (game.system.CONST.baseItems).
      // Registre vide : aucun objet n'est ajouté, ce qui est le cas nominal d'un monde sans module.
      if (game.system.CONST.baseItems.length > 0) {
        const items = await Promise.all(game.system.CONST.baseItems.map((uuid) => fromUuid(uuid)))
        // The method updateSource will merge the arrays for embedded collections
        updates.items = items.filter((i) => i).map((i) => game.items.fromCompendium(i, { keepId: true, clearFolder: true }))
      }
    }

    this.parent.updateSource(updates)
  }

  /** @inheritDoc */
  async _preUpdate(changes, options, user) {
    if (foundry.utils.hasProperty(changes, "system.attributes.hp.value")) {
      // Cas des points de vie à 1 : statut affaibli
      if (changes.system.attributes.hp.value === 1 && !this.parent.statuses.has("weakened")) {
        if (this.parent.statuses.has("unconscious") && this.parent.getFlag("co2", "statuses.unconsciousFromZeroHP")) {
          await this.parent.toggleStatusEffect("unconscious", { active: false })
          await this.parent.unsetFlag("co2", "statuses.unconsciousFromZeroHP")
        }
        await this.parent.toggleStatusEffect("weakened", { active: true })
        await this.parent.setFlag("co2", "statuses.weakenedFromOneHP", true)
      }

      // Cas des points de vie > 1 : suppression des statuts affaibli et inconscient
      if (changes.system.attributes.hp.value > 1) {
        if (this.parent.statuses.has("weakened") && this.parent.getFlag("co2", "statuses.weakenedFromOneHP")) {
          await this.parent.toggleStatusEffect("weakened", { active: false })
          await this.parent.unsetFlag("co2", "statuses.weakenedFromOneHP")
        }
        if (this.parent.statuses.has("unconscious") && this.parent.getFlag("co2", "statuses.unconsciousFromZeroHP")) {
          await this.parent.toggleStatusEffect("unconscious", { active: false })
          await this.parent.unsetFlag("co2", "statuses.unconsciousFromZeroHP")
        }
      }

      // FIXME Ca ne marche pas
      // Cas des DM temporaires supérieurs au nombre de PV restant
      // PV mis à 0, et si c'est un PNJ c'est la mort
      if (this.isTempDmSuperiorToCurrentHp) {
        if (this.parent.type !== "character") await this.parent.toggleStatusEffect("dead", { active: true })
      }
    }
  }

  get fpFromFamily() {
    return SYSTEM.FAMILIES[this.profile?.system.family]?.fp ?? 0
  }

  get rpFromFamily() {
    return SYSTEM.FAMILIES[this.profile?.system.family]?.recoveryBonus ?? 0
  }

  get currentLevel() {
    return this.attributes.level
  }

  /**
   * Retrieves the main profile item from the items array.
   *
   * @returns {Object|undefined} The main profile item if found, otherwise undefined.
   */
  get profile() {
    return this.parent.items.find((item) => item.type === SYSTEM.ITEM_TYPE.profile.id && item.system.mainProfile)
  }

  /**
   * Checks if the character's profile belongs to the "mage" family.
   *
   * @returns {boolean} Returns true if the profile exists and its system family is "mage"; otherwise, false.
   */
  get hasProfileMageFamily() {
    const profile = this.profile
    return profile && profile.system.family === "mage"
  }

  prepareDerivedData() {
    super.prepareDerivedData()

    this._prepareAbilities()

    this._prepareHPMax()

    this._prepareMovement()

    // Préparation des données de combat : Attaque de contact, attaque à distance, attaque magique, initiative, défense
    for (const [key, skill] of Object.entries(this.combat)) {
      if (key === SYSTEM.COMBAT.crit.id || key === SYSTEM.COMBAT.dr.id) {
        continue
      }
      // Somme du bonus de la feuille et du bonus des actives effects
      const bonuses = Object.values(skill.bonuses).reduce((prev, curr) => prev + curr)
      const abilityBonus = this.abilities[skill.ability].value

      if ([SYSTEM.COMBAT.melee.id, SYSTEM.COMBAT.ranged.id, SYSTEM.COMBAT.magic.id].includes(key)) {
        this._prepareAttack(key, skill, abilityBonus, bonuses)
      }

      if (key === SYSTEM.COMBAT.init.id) {
        this._prepareInit(skill, abilityBonus, bonuses)
      }

      if (key === SYSTEM.COMBAT.def.id) {
        this._prepareDef(skill, abilityBonus, bonuses)
      }
    }

    this._prepareCrit()

    this._prepareDR()

    for (const [key, skill] of Object.entries(this.resources)) {
      // Somme du bonus de la feuille et du bonus des actives effects
      const bonuses = Object.values(skill.bonuses).reduce((prev, curr) => prev + curr)

      // Points de chance  - Fortune Points - FP
      if (key === SYSTEM.RESOURCES.fortune.id) {
        this._prepareFP(skill, bonuses)
      }

      // Points de mana - Mana Points - MP
      if (key === SYSTEM.RESOURCES.mana.id) {
        this._prepareMP(skill, bonuses)
      }

      // Dés de récupération - Recovery Points - RP
      if (key === SYSTEM.RESOURCES.recovery.id) {
        this._prepareRP(skill, bonuses)
      }
    }

    // XP dépensés dans les capacités des voies
    // Un personnage a 3 points de capacités au niveau 1, et 2 points de capacités par niveau supplémentaire
    // Un personnage avec un profil de la famille des mages a un point de capacité supplémentaire au niveau 1
    this.attributes.xp.max = 3 + 2 * (this.attributes.level - 1) + (this.hasProfileMageFamily ? 1 : 0)
    // His._prepareVision()
  }

  /**
   * Calcule la valeur et le mod des caractéristiques <br/>
   *              Valeur = base + bonus + modificateurs <br/>
   *              bonus est à la somme du bonus de la fiche et du champ dédié aux Active Effets <br/>
   *              modificateurs est la somme de tous les modificateurs modifiant la caractéristique, quelle que soit la source
   */
  _prepareAbilities() {
    for (const [key, ability] of Object.entries(this.abilities)) {
      // Somme du bonus de la feuille et du bonus des actives effects
      const bonuses = Object.values(ability.bonuses).reduce((prev, curr) => prev + curr)
      const abilityModifiers = this.computeTotalModifiersByTarget(this.abilityModifiers, key)

      // Dé bonus donné par un modificateur, pour l'affichage. Distinct de `superior`, trait coché sur la fiche : le jet compte chaque source une fois
      ability.hasBonusDice = this.bonusDiceModifiers.some((m) => m.target === key)

      ability.modifiers = abilityModifiers.total

      ability.value = ability.base + bonuses + ability.modifiers
      ability.tooltipValue = Utils.getTooltip(Utils.getAbilityName(key), ability.base).concat(abilityModifiers.tooltip, Utils.getTooltip("Bonus", bonuses))
    }

    // Cas particulier de l'agilité : la valeur maximum est définie par l'armure. La formule est : le max est 8 - DEF de l'armure
    let maxAgility = 8
    let armors = this.parent.equippedArmors
    if (armors) {
      // Défense de la première armure équipée
      const armor = armors[0]
      if (armor) {
        const defense = armor.system.defense
        maxAgility = 8 - defense
      }
      if (this.abilities.agi.value > maxAgility) {
        this.abilities.agi.value = Math.min(this.abilities.agi.value, maxAgility)
        this.abilities.agi.tooltipValue = this.abilities.agi.tooltipValue.concat(Utils.getTooltip("Max armure", maxAgility))
      }
    }
  }

  _prepareHPMax() {
    const hpMaxBonuses = Object.values(this.attributes.hp.bonuses).reduce((prev, curr) => prev + curr)
    const hpMaxModifiers = this.computeTotalModifiersByTarget(this.attributeModifiers, "hp")

    const nbProfiles = this.parent.items.filter((item) => item.type === SYSTEM.ITEM_TYPE.profile.id).length

    const constitutionBonus = this.attributes.level * this.abilities.con.value
    // Pas de profil
    if (nbProfiles === 0) {
      this.attributes.hp.base = 0
      this.attributes.hp.max = this.attributes.hp.base + constitutionBonus + hpMaxBonuses + hpMaxModifiers.total
      this.attributes.hp.tooltip = Utils.getTooltip("Base ", this.attributes.hp.base).concat(
        Utils.getTooltip(Utils.getAbilityName("con"), constitutionBonus),
        hpMaxModifiers.tooltip,
        Utils.getTooltip("Bonus", hpMaxBonuses),
      )
    }
    // Profil unique
    else if (nbProfiles === 1) {
      // Calcul de la base de PV sans le bonus de constitution
      // Au niveau 1 : 2 * PV de la famille
      // Pour chaque niveau supplémentaire : + PV de la famille
      const pvData = { profile: this.profile, value: SYSTEM.FAMILIES[this.profile?.system.family]?.hp ?? 0 }

      // Point d'extension : un module (ex. cof2-compagnon / profil Psionique) peut surcharger les PV/niveau du profil
      Hooks.callAll("co2.computeProfileHpPerLevel", this.parent, pvData)

      const pvFromFamily = pvData.value

      // Une voie de prestige octroie sa propre vigueur, qui remplace celle du profil au niveau où l'on choisit une de ses capacités
      const currentprestige = this.parent.paths.find((item) => item.system.subtype === SYSTEM.PATH_TYPES.prestige.id)
      const pvPrestige = currentprestige?.system.pvByLevel ?? 0
      const { base, prestige: currentprestigePV } = computeProfileHp({
        level: this.attributes.level,
        pvFromFamily,
        pvPrestige,
        learnedPrestige: pvPrestige > 0 ? currentprestige.system.numberLearnedCapacities : 0,
      })
      this.attributes.hp.base = base

      this.attributes.hp.max = this.attributes.hp.base + constitutionBonus + hpMaxBonuses + hpMaxModifiers.total + currentprestigePV
      this.attributes.hp.tooltip = Utils.getTooltip("Base ", this.attributes.hp.base).concat(
        Utils.getTooltip(currentprestige?.name ?? "", currentprestigePV),
        Utils.getTooltip(Utils.getAbilityName("con"), constitutionBonus),
        hpMaxModifiers.tooltip,
        Utils.getTooltip("Bonus", hpMaxBonuses),
      )
    }
    // Profil hybride
    else if (nbProfiles > 1) {
      // La base est saisie à la main : la vigueur d'une éventuelle voie de prestige n'est volontairement pas calculée ici, elle se saisit dans la base
      const tooltipBase = Utils.getTooltip("Base", this.attributes.hp.base)

      this.attributes.hp.max = this.attributes.hp.base + constitutionBonus + hpMaxBonuses + hpMaxModifiers.total

      this.attributes.hp.tooltip = tooltipBase.concat(
        Utils.getTooltip(Utils.getAbilityName("con"), constitutionBonus),
        hpMaxModifiers.tooltip,
        Utils.getTooltip("Bonus", hpMaxBonuses),
      )
    }

    if (this.attributes.hp.value > this.attributes.hp.max) this.attributes.hp.value = this.attributes.hp.max // On ne depasse pas le max
  }

  _prepareMovement() {
    const movementModifiers = this.computeTotalModifiersByTarget(this.attributeModifiers, "mov")
    this.attributes.movement.value = this.attributes.movement.base + this.attributes.movement.bonuses.sheet + this.attributes.movement.bonuses.effects + movementModifiers.total
  }

  /**
   * Permet de savoir si le personnage a un modifier lui attribuant la vision dans le noir
   */
  get hasDarkVisionModifier() {
    let modifiersVision = this.stateModifiers.find((m) => m.target === "darkvision")
    return modifiersVision !== undefined && modifiersVision !== null
  }

  /**
   * Permet de savoir si le personnage a DarkVision activé
   */
  get hasDarkVisionActivated() {
    return this.parent.prototypeToken.sight?.visionMode === "darkvision"
  }

  /**
   * On regarde si un modifier modifie la vision et on l'active / désactive selon l'appuie sur le bouton toggle de la fiche de perso
   * @param {boolean} active Active (tue) ou désactive (false) la vision dans le noir
   */
  async toggleDarkVision(active) {
    const modifiers = this.stateModifiers
    if (!modifiers) return { total: 0, tooltip: "" }
    let currentactor = this.parent
    let modifiersVision = modifiers.find((m) => m.target === "darkvision")
    if (modifiersVision && !this.hasDarkVisionActivated && active) {
      // On stock l'ancinne valeur de distance (cf fix#141)
      this.oldDistanceView = this.parent.prototypeToken.sight.range
      this.parent?.update({ "system.oldDistanceView": this.oldDistanceView })
      const prototypeToken = {}
      Object.assign(prototypeToken, {
        sight: { enabled: true, visionMode: "darkvision", range: modifiersVision.value, saturation: -1 },
        actorLink: true,
        disposition: 1,
      })
      this.parent?.update({ prototypeToken: prototypeToken })
      let targets = this.parent.getActiveTokens(true, true)
      for (let i = 0; i < targets.length; i++) {
        let sight = {}
        Object.assign(sight, { enabled: true, visionMode: "darkvision", range: modifiersVision.value, saturation: -1 })
        targets[i].updateSource({ sight })
      }
    }

    // Inversement on le desactive
    if (!active && this.hasDarkVisionActivated) {
      // On le retire
      const prototypeToken = {}
      Object.assign(prototypeToken, {
        sight: { enabled: true, visionMode: "basic", range: this.oldDistanceView, saturation: 0 },
        actorLink: true,
        disposition: 1,
      })
      this.parent?.update({ prototypeToken: prototypeToken })
      let targets = this.parent.getActiveTokens(true, true)
      for (let i = 0; i < targets.length; i++) {
        let sight = {}
        Object.assign(sight, { enabled: true, visionMode: "basic", range: this.oldDistanceView, saturation: 0 })
        targets[i].updateSource({ sight })
      }
    }
  }

  /**
   * Calcul les scores de combat melee/distance/magique
   * @param {*} key clef dans la table des attributs : 'melee', 'ranged', 'magic'
   * @param {*} skill Element pour lequel on calcul la valeur et le tooltip (ex : combat.melee combat.ranged, combat.magic)
   * @param {*} abilityBonus Bonus accordé par l'attribut (ex : bonus d'agilité)
   * @param {*} bonuses Autres bonus (customeffect par ex)
   */
  _prepareAttack(key, skill, abilityBonus, bonuses) {
    // Le bonus de niveau est limité à 10
    const levelBonus = Math.min(this.attributes.level, 10)
    const combatModifiers = this.computeTotalModifiersByTarget(this.combatModifiers, key)

    skill.base = abilityBonus + levelBonus
    skill.tooltipBase = Utils.getTooltip(game.i18n.localize("CO.label.long.level"), levelBonus).concat(Utils.getTooltip(Utils.getAbilityName(skill.ability), abilityBonus))

    skill.value = skill.base + bonuses + combatModifiers.total
    skill.tooltipValue = skill.tooltipBase.concat(combatModifiers.tooltip, this.getCombatBonusesTooltip(key, bonuses))
  }

  /**
   * Dans COF : 10 + PER + Bonus Capacités
   * @param {*} skill
   * @param {*} abilityBonus
   * @param {*} bonuses
   */
  _prepareInit(skill, abilityBonus, bonuses) {
    const initModifiers = this.computeTotalModifiersByTarget(this.combatModifiers, SYSTEM.COMBAT.init.id)

    skill.base = DefaultConfiguration.baseInitiative()
    skill.tooltipBase = Utils.getTooltip("Base", skill.base)

    skill.base += abilityBonus
    skill.tooltipBase = skill.tooltipBase.concat(Utils.getTooltip(Utils.getAbilityName(skill.ability), abilityBonus))

    skill.value = skill.base + bonuses + initModifiers.total
    skill.tooltipValue = skill.tooltipBase.concat(initModifiers.tooltip, this.getCombatBonusesTooltip(SYSTEM.COMBAT.init.id, bonuses))
  }

  /**
   * Calcule la défense
   * Dans COF : 10 + AGILITE + Modificateurs (Bonus Armure + Bonus Bouclier + Bonus Capacités)
   * @param {*} skill
   * @param {*} abilityBonus
   * @param {*} bonuses
   */
  _prepareDef(skill, abilityBonus, bonuses) {
    const defModifiers = this.computeTotalModifiersByTarget(this.combatModifiers, SYSTEM.COMBAT.def.id)

    skill.base = DefaultConfiguration.baseDefense()
    skill.tooltipBase = Utils.getTooltip("Base", skill.base)

    skill.base += abilityBonus
    skill.tooltipBase = skill.tooltipBase.concat(Utils.getTooltip(Utils.getAbilityName(skill.ability), abilityBonus))

    skill.value = skill.base

    // Ajout du bonus de l'armure
    const armorDef = this.parent.defenseFromArmor
    if (armorDef > 0) {
      skill.value += armorDef
      skill.tooltipBase = skill.tooltipBase.concat(Utils.getTooltip("Armure", armorDef))
    }

    // Ajout du bonus du bouclier
    const shieldDef = this.parent.defenseFromShield
    if (shieldDef > 0) {
      skill.value += shieldDef
      skill.tooltipBase = skill.tooltipBase.concat(Utils.getTooltip("Bouclier", shieldDef))
    }

    skill.value += bonuses + defModifiers.total
    skill.tooltipValue = skill.tooltipBase.concat(defModifiers.tooltip, this.getCombatBonusesTooltip(SYSTEM.COMBAT.def.id, bonuses))
  }

  /**
   * Calcule la valeur du critique en ajoutant les bonus
   * Un bonus de 1 au critique donne une valeur de 19 au lieu de 20
   * La valeur minimum est 16
   */
  _prepareCrit() {
    this.combat.crit.base = SYSTEM.BASE_CRITICAL
    this.combat.crit.tooltipValue = Utils.getTooltip("Base", this.combat.crit.base)

    // Somme des bonus des modifiers
    const critModifiers = this.computeTotalModifiersByTarget(this.combatModifiers, SYSTEM.COMBAT.crit.id)

    if (critModifiers.total > 0) {
      this.combat.crit.value = Math.max(16, SYSTEM.BASE_CRITICAL - critModifiers.total)
      this.combat.crit.tooltipValue += Utils.getTooltip("Bonus", critModifiers.tooltip)
    } else {
      this.combat.crit.value = this.combat.crit.base
    }
  }

  /**
   * Calcule la valeur de la résistance aux dommages en ajoutant les bonus
   */
  _prepareDR() {
    this.combat.dr.base = 0
    this.combat.dr.tooltipBase = Utils.getTooltip("Base", 0)

    // Somme des bonus des modifiers
    const drModifiers = this.computeTotalModifiersByTarget(this.combatModifiers, SYSTEM.COMBAT.dr.id)

    // Somme du bonus de la feuille et du bonus des actives effects
    const bonuses = Object.values(this.combat.dr.bonuses).reduce((prev, curr) => prev + curr)
    this.combat.dr.value = this.combat.dr.base + bonuses + drModifiers.total
    this.combat.dr.tooltipValue = this.combat.dr.tooltipBase.concat(drModifiers.tooltip, Utils.getTooltip("Bonus", bonuses))
  }

  /**
   * Calcule les points de chance
   * Dans COF : 2 + CHARISME + Modificateurs
   * Prepares the FP (Fortune Points) for a given skill by calculating its base value,
   * applying bonuses, and computing resource modifiers.
   *
   * @param {Object} skill The skill object to prepare FP for.
   * @param {number} bonuses The additional bonuses to apply to the skill's FP.
   */
  _prepareFP(skill, bonuses) {
    const baseFP = this._computeBaseFP()
    skill.base = baseFP.value
    skill.tooltipBase = baseFP.tooltip

    const resourceModifiers = this.computeTotalModifiersByTarget(this.resourceModifiers, SYSTEM.MODIFIERS_TARGET.fp.id)
    skill.max = skill.base + bonuses + resourceModifiers.total
    skill.value = Math.min(skill.max, skill.value) // On ne depasse pas le max
    skill.tooltip = skill.tooltipBase.concat(resourceModifiers.tooltip, Utils.getTooltip("Bonus", bonuses))
  }

  /**
   * Computes the base FP (Force Points) for the character.
   *
   * The base FP is calculated as the sum of a base value (2), the character's charisma ability value,
   * and any additional FP from the character's family.
   * 2 + Charisma MOD + 1 (for the adventurer's family).
   *
   * @returns {Object} An object containing:
   *   - `value` {number}: The computed base FP value.
   *   - `tooltip` {string}: A tooltip string providing details on the components of the base FP.
   */
  _computeBaseFP() {
    const abilityBonus = this.abilities[this.resources.fortune.ability].value
    const baseFP = DefaultConfiguration.baseFortune()
    const value = baseFP + abilityBonus + this.fpFromFamily
    let tooltip = Utils.getTooltip("Base", baseFP)
    tooltip = tooltip.concat(Utils.getTooltip(Utils.getAbilityName(this.resources.fortune.ability), this.abilities.cha.value))
    if (this.fpFromFamily > 0) tooltip = tooltip.concat(Utils.getTooltip("Profil", this.fpFromFamily))
    return { value, tooltip }
  }

  /**
   * Calcule les points de mana
   * Dans COF : si le personnage a au moins un sort, VOLONTE + Nombre de sorts Modificateurs
   * Prepares the MP (Magic Points) for a given skill by calculating its base value,
   * applying resource modifiers, and adding any additional bonuses.
   *
   * @param {Object} skill The skill object to prepare MP for.
   * @param {number} bonuses Additional bonuses to be added to the skill's MP.
   */
  _prepareMP(skill, bonuses) {
    const baseMP = this._computeBaseMP()
    skill.base = baseMP.value
    skill.tooltipBase = baseMP.tooltip

    const resourceModifiers = this.computeTotalModifiersByTarget(this.resourceModifiers, SYSTEM.MODIFIERS_TARGET.mp.id)
    skill.max = skill.base + bonuses + resourceModifiers.total
    skill.value = Math.min(skill.max, skill.value) // On ne depasse pas le max
    skill.tooltip = skill.tooltipBase.concat(resourceModifiers.tooltip, Utils.getTooltip("Bonus", bonuses))
  }

  /**
   * Computes the base MP (Magic Points) for the character.
   * Si le personnage a au moins une capacité signalée par un * (donc un sort), il a alors VOL + nb de sorts points de Mana
   * @returns {number} The base MP value. Returns 0 if the character has no spells.
   */
  _computeBaseMP() {
    let value = 0
    if (!this.hasSpells) return { value, tooltip: "Pas de sorts" }
    const nbSpells = this.nbSpells
    const baseValue = this.abilities[this.resources.mana.ability].value
    let tooltip = Utils.getTooltip("Nb de sorts", nbSpells)
    tooltip = tooltip.concat(Utils.getTooltip(Utils.getAbilityName(this.resources.mana.ability), baseValue))
    return { value: baseValue + nbSpells, tooltip }
  }

  /**
   * Prepares the RP (Resource Points) for a given skill by computing its base value,
   * applying resource modifiers, and adding any additional bonuses.
   *
   * @param {Object} skill The skill object to prepare RP for.
   * @param {number} bonuses Additional bonuses to be added to the skill's RP.
   */
  _prepareRP(skill, bonuses) {
    const baseRP = this._computeBaseRP()
    skill.base = baseRP.value
    skill.tooltipBase = baseRP.tooltip

    const resourceModifiers = this.computeTotalModifiersByTarget(this.resourceModifiers, SYSTEM.MODIFIERS_TARGET.rp.id)
    skill.max = skill.base + bonuses + resourceModifiers.total
    skill.value = Math.min(skill.max, skill.value) // On ne depasse pas le max
    skill.tooltip = skill.tooltipBase.concat(resourceModifiers.tooltip, Utils.getTooltip("Bonus", bonuses))
  }

  /**
   * Computes the base RP (Resource Points) for the character.
   *
   * The base RP is calculated as the sum of:
   * - A constant value of 2
   * - The character's Constitution ability value
   * - The RP value from the character's family : 1 dé supplémentaire pour la famille des mystiques
   *
   * @returns {number,string} The computed base RP value and tooltip
   */
  _computeBaseRP() {
    const baseRP = DefaultConfiguration.baseRecovery()
    const baseValue = this.abilities[this.resources.recovery.ability].value
    const value = baseRP + baseValue + this.rpFromFamily
    let tooltip = Utils.getTooltip("Base", baseRP)
    tooltip = tooltip.concat(Utils.getTooltip(Utils.getAbilityName(this.resources.recovery.ability), baseValue))
    if (this.rpFromFamily > 0) tooltip = tooltip.concat(Utils.getTooltip("Profil", this.rpFromFamily))
    return { value, tooltip }
  }

  // #region accesseurs

  /**
   * Retrieves a list of spell items from the character's inventory : item of type capacity with property spell at true
   *
   * @returns {Array} An array of items that are of type 'CAPACITY' and are spells.
   */
  get spells() {
    return this.parent.items.filter((item) => item.type === SYSTEM.ITEM_TYPE.capacity.id && item.system.isSpell && item.system.learned)
  }

  /**
   * Checks if the character has any spells.
   *
   * @returns {boolean} True if the character has spells, otherwise false.
   */
  get hasSpells() {
    return this.spells.length > 0
  }

  /**
   * Gets the number of spells : item of type capacity with property spell at true
   *
   * @returns {number} The number of spells.
   */
  get nbSpells() {
    return this.spells.length
  }

  /**
   * Gets the hit dice (hd) for the character : it's the recovery dice value from the character's profile
   *
   * @returns {number|undefined} The recovery dice value from the character's profile system, or undefined if not available.
   */
  get hd() {
    return this.profile?.system.recoveryDice ?? undefined
  }

  /**
   * Retourne Toutes les actions visibles des capacités et des équipements sous forme d'un tableau d'actions
   */
  async getVisibleActions() {
    let allActions = []
    for (const item of this.parent.items) {
      if ([SYSTEM.ITEM_TYPE.equipment.id, SYSTEM.ITEM_TYPE.capacity.id].includes(item.type) && item.actions.length > 0) {
        const itemActions = await item.getVisibleActions()
        allActions.push(...itemActions)
      }
    }
    return allActions
  }

  // #endregion

  /**
   * Construit la formule de soin d'une récupération (rapide ou complète) : dé de récupération + demi-niveau
   * + modificateurs de récupération. Extrait ici pour être réutilisé à la fois par le flux par défaut et par
   * les extensions (ex. cof2-compagnon, qui soigne les PV dans sa propre fenêtre de récupération).
   *
   * @param {boolean} isFullRest true pour une récupération complète (résultat maximal du dé), false pour rapide.
   * @returns {string} La formule de soin (ex. "d8 + 3").
   */
  getRecoveryHealFormula(isFullRest) {
    const hd = this.hd
    const level = Math.round(this.attributes.level / 2) // +1/2 niveau
    let formula
    if (!isFullRest) {
      formula = `${hd} + ${level}`
    } else {
      // Récupération complète : résultat maximal du dé (sauf s'il n'y a pas de DR max, on lance alors le dé)
      formula = this.resources.recovery.max === 0 ? `${hd} + ${level}` : `${hd.replace("d", "")} + ${level}`
    }
    const recoveryModifiers = this.computeTotalModifiersByTarget(this.attributeModifiers, isFullRest ? "recoveryFull" : "recoveryFast", true)
    if (recoveryModifiers.total !== 0 && recoveryModifiers.total !== "") {
      formula = `${formula} + ${recoveryModifiers.total}`
    }
    return formula
  }

  /**
   * Point d'extension asynchrone de la récupération. Émet le hook `co2.preUseRecovery` et attend les
   * gardes enregistrées par d'éventuels modules (même mécanisme async que `co2.preActivateAction`).
   *
   * Un module qui souhaite **remplacer** la récupération liée à un DR (son propre dialogue, la dépense
   * du DR, le soin, d'éventuelles ressources propres) enregistre une garde — via `guard(promise)` —
   * dont la promesse résout sur `true` : le système saute alors son flux par défaut (dialogue + dépense
   * de DR + soin). Toute autre valeur (ou aucune garde) laisse la récupération standard s'exécuter.
   *
   * Si le joueur annule la fenêtre du module, celui-ci appelle `cancel()` avant de résoudre sur `true` :
   * une récupération rapide est alors abandonnée, sans recharger les capacités ni remettre les DM temporaires à 0.
   * Sans effet sur une récupération complète, dont la recharge a déjà eu lieu.
   * Le hook n'est pas émis pour une récupération rapide sans DR disponible : il n'y a rien à dépenser.
   *
   * Pour seulement **ajouter** au soin, préférer les modificateurs `recoveryFast`/`recoveryFull` ;
   * pour **réagir après** la récupération, écouter le hook `co2.postUseRecovery`.
   * (Ex. de consommateur : le module cof2-compagnon, fenêtre de récupération PV/PE.)
   *
   * @param {boolean} isFullRest true pour une récupération complète, false pour une rapide.
   * @returns {Promise<{handled: boolean, cancelled: boolean}>} handled : un module a pris en charge la récupération
   * à la place du système ; cancelled : le joueur l'a annulée depuis la fenêtre du module.
   */
  async _askModulesForRecovery(isFullRest) {
    const guards = []
    let cancelled = false
    Hooks.callAll("co2.preUseRecovery", this.parent, {
      isFullRest,
      guard: (p) => guards.push(Promise.resolve(p)),
      cancel: () => {
        cancelled = true
      },
    })
    const handled = (await Promise.all(guards)).some((v) => v === true)
    return { handled, cancelled }
  }

  /**
   * Effets d'une récupération qui ne dépendent pas de la dépense d'un DR : recharge des capacités et
   * remise à 0 des DM temporaires.
   *
   * @param {boolean} isFullRest true pour une récupération complète, false pour une rapide.
   * @returns {Promise<void>}
   */
  async _applyRestReset(isFullRest) {
    await this.recoverCapacityCharges(isFullRest)
    await this.parent.update({ "system.attributes.tempDm": 0 })
  }

  /**
   * Gère le processus de récupération pour un personnage, soit par un repos rapide, soit par un repos complet.
   * Dépenser un DR pendant une récupération rapide est facultatif (COF2 p. 221) : sans DR, les capacités
   * « une fois par combat » sont rechargées mais les PV ne sont pas restaurés.
   *
   * @param {boolean} isFullRest Indique si la récupération est un repos complet (true) ou un repos rapide (false).
   * @returns {Promise<void>} Une promesse qui se résout lorsque le processus de récupération est terminé.
   */
  async useRecovery(isFullRest) {
    let hp = this.attributes.hp
    let rp = this.resources.recovery
    let mp = this.resources.mana
    const newRp = foundry.utils.duplicate(rp)

    // Récupération rapide
    if (!isFullRest) {
      let spendRecoveryPoint = false
      if (rp.value > 0) {
        // Un module peut prendre en charge lui-même la récupération à la place du système (voir co2.preUseRecovery)
        const { handled, cancelled } = await this._askModulesForRecovery(isFullRest)
        if (handled) {
          if (!cancelled) await this._applyRestReset(isFullRest)
          return
        }

        // On propose d'utiliser un DR ; fermer la fenêtre (null) annule la récupération
        spendRecoveryPoint = await foundry.applications.api.DialogV2.confirm({
          window: { title: game.i18n.localize("CO.dialogs.fastRest.title") },
          content: game.i18n.localize("CO.dialogs.fastRest.content"),
          rejectClose: false,
          modal: true,
        })
        if (spendRecoveryPoint === null) return
      } else {
        ui.notifications.info(game.i18n.localize("CO.notif.fastRestWithoutRecoveryPoint"))
      }

      await this._applyRestReset(isFullRest)

      // Dépense d'un DR et récupération de PV
      if (spendRecoveryPoint) {
        const formula = this.getRecoveryHealFormula(isFullRest)
        await this.parent.rollHeal(null, {
          actionName: game.i18n.format("CO.ui.fastRest"),
          healFormula: formula,
          targetType: SYSTEM.RESOLVER_TARGET.self.id,
          targets: [this.parent],
        })
        newRp.value = rp.value - 1
        await this.parent.update({ "system.resources.recovery.value": newRp.value })
      }
    }
    // Récupération complète
    else {
      await this._applyRestReset(isFullRest)

      // Récupération du mana
      if (mp.value < mp.max) {
        const proceed = await foundry.applications.api.DialogV2.confirm({
          window: { title: `${game.i18n.localize("CO.dialogs.fullRest.title")} - ${game.i18n.localize("CO.dialogs.fullRest.manaTitle")}` },
          content: game.i18n.localize("CO.dialogs.fullRest.manaContent"),
          rejectClose: false,
          modal: true,
        })
        if (proceed) {
          await this.parent.update({ "system.resources.mana.value": mp.max })
        }
      }

      // Un module peut prendre en charge lui-même la récupération à la place du système (voir co2.preUseRecovery)
      const { handled } = await this._askModulesForRecovery(isFullRest)
      if (handled) return

      const proceedFullRestRollDice = await foundry.applications.api.DialogV2.confirm({
        window: { title: game.i18n.localize("CO.dialogs.spendRecoveryPoint.title") },
        content: game.i18n.localize("CO.dialogs.spendRecoveryPoint.content"),
        rejectClose: false,
        modal: true,
      })

      if (proceedFullRestRollDice) {
        const formula = this.getRecoveryHealFormula(isFullRest)

        const labelTooltip = game.i18n.format("CO.ui.fullRestLabelTooltip", { formula: formula })
        // Await this._applyRecovery(hp, formula, game.i18n.localize("CO.dialogs.fullRest.title"), labelTooltip)
        await this.parent.rollHeal(null, {
          actionName: game.i18n.format("CO.ui.fullRest"),
          healFormula: formula,
          targetType: SYSTEM.RESOLVER_TARGET.self.id,
          targets: [this.parent],
        })
        // On aurait dû gagner 1 DR mais si on l'utilise pour la récup on va pas faire +1 et -1.
      } else {
        // Récupération d'un DR puisqu'on en dépense pas
        if (rp.value < rp.max) {
          newRp.value = rp.value + 1
          await this.parent.update({ "system.resources.recovery.value": newRp.value })
        }
      }
    }

    // Hook d'extension : récupération des Points d'Ego (ex. cof2-compagnon) après un repos
    Hooks.callAll("co2.postUseRecovery", this.parent, { isFullRest })
  }

  /**
   * Recharge les charges d'utilisation des capacités lors des récupérations
   * @param {boolean} fullRest Indique s'il s'agit d'une récupération rapide (false) ou longue (true)
   */
  async recoverCapacityCharges(fullRest) {
    const capacities = this.parent.capacities
    if (capacities.length !== 0) {
      // TODO Optimiser pour faire un seul update à la fin
      for (const capacity of capacities) {
        // Une fréquence journalière a besoin d'une récupération complète pour recharger les charges
        if (capacity.system.frequency === SYSTEM.CAPACITY_FREQUENCY.daily.id && fullRest) {
          capacity.system.charges.current = capacity.system.charges.max
          await capacity.update({ "system.charges.current": capacity.system.charges.current })
        }
        // Une fréquence de combat est rechargée à chaque récupération
        if (capacity.system.frequency === SYSTEM.CAPACITY_FREQUENCY.combat.id) {
          capacity.system.charges.current = capacity.system.charges.max
          await capacity.update({ "system.charges.current": capacity.system.charges.current })
        }
      }
    }
  }

  /**
   * Calculates the total experience points (XP) spent by the character.
   *
   * This function iterates through the character's paths and their associated capacities,
   * summing up the XP cost of each learned capacity. It also includes capacities that are
   * not associated with any paths.
   * It as the otherCapacitiesPointsSpent value
   *
   * @returns {Promise<number>} The total XP spent by the character.
   */
  async getSpentXP() {
    const paths = this.parent.paths
    let xp = 0

    // Capacités des voies
    for (const path of paths) {
      const capacities = path.system.capacities
      for (const [index, capacityUuid] of capacities.entries()) {
        const { id } = foundry.utils.parseUuid(capacityUuid)
        const capacity = this.parent.items.get(id)
        if (capacity && capacity.system.learned) xp += capacity.system.getXpCost()
      }
    }

    // Capacités hors voies
    const capacities = this.parent.capacitiesOffPaths
    for (const capacity of capacities) {
      if (capacity.system.learned) xp += capacity.system.getXpCost()
    }

    // Ajout des points de capacités dépensés ailleurs que dans les capacités
    xp += this.otherCapacitiesPointsSpent

    return xp
  }

  /**
   * Asynchronously calculates the available experience points (XP) for a character.
   *
   * @returns {Promise<number>} A promise that resolves to the available XP.
   */
  async getAvailableXP() {
    const spentXP = await this.getSpentXP()
    return this.attributes.xp.max - spentXP
  }

  async spendDR(nbDices, heal = false) {
    const current = this.resources.recovery.value
    if (current > 0) {
      let newValue = Math.max(current - nbDices, 0)
      await this.parent.update({ "system.resources.recovery.value": newValue })
    }
  }

  // Parcourt toutes les actions de tous les items du personnage et met à jour la source des actions
  async updateAllActionsUuid() {
    const actorId = this.parent.id
    for (const item of this.parent.items) {
      // Equipements et capacités
      if ([SYSTEM.ITEM_TYPE.equipment.id, SYSTEM.ITEM_TYPE.capacity.id].includes(item.type) && item.actions.length > 0) {
        // Pour une capacité on met à jour le path
        if (item.type === SYSTEM.ITEM_TYPE.capacity.id && item.system.path) {
          const { primaryType, primaryId, type, id } = foundry.utils.parseUuid(item.system.path)
          const newPath = [primaryType, actorId, type, id].flat().filterJoin(".")
          await item.update({ "system.path": newPath })
        }
        const actions = item.toObject().system.actions
        for (const action of actions) {
          const { primaryType, primaryId, type, id } = foundry.utils.parseUuid(action.source)
          const newSource = [primaryType, actorId, type, id].flat().filterJoin(".")
          action.source = newSource
          if (action.modifiers.length > 0) {
            for (const modifier of action.modifiers) {
              modifier.source = newSource
            }
          }
        }
        await item.update({ "system.actions": actions })
      }
      // Profile et features
      else if ([SYSTEM.ITEM_TYPE.profile.id, SYSTEM.ITEM_TYPE.feature.id].includes(item.type)) {
        if (item.modifiers && item.modifiers.length > 0) {
          const modifiers = item.toObject().system.modifiers
          for (const modifier of modifiers) {
            const { primaryType, primaryId, type, id } = foundry.utils.parseUuid(modifier.source)
            const newSource = [primaryType, actorId, type, id].flat().filterJoin(".")
            modifier.source = newSource
          }
          await item.update({ "system.modifiers": modifiers })
        }
        const paths = item.system.paths
        const newPaths = paths.map((pathUuid) => {
          const { primaryType, primaryId, type, id } = foundry.utils.parseUuid(pathUuid)
          return [primaryType, actorId, type, id].flat().filterJoin(".")
        })
        await item.update({ "system.paths": newPaths })

        if (item.type === SYSTEM.ITEM_TYPE.feature.id) {
          const capacities = item.system.capacities
          const newCapacities = capacities.map((capacityUuid) => {
            const { primaryType, primaryId, type, id } = foundry.utils.parseUuid(capacityUuid)
            return [primaryType, actorId, type, id].flat().filterJoin(".")
          })
          await item.update({ "system.capacities": newCapacities })
        }
      }
      // Voie : on met à jour le tableau des capacités
      else if (item.type === SYSTEM.ITEM_TYPE.path.id) {
        const capacities = item.system.capacities
        const newCapacities = capacities.map((capacityUuid) => {
          const { primaryType, primaryId, type, id } = foundry.utils.parseUuid(capacityUuid)
          return [primaryType, actorId, type, id].flat().filterJoin(".")
        })
        await item.update({ "system.capacities": newCapacities })
      }
    }
  }

  /**
   * Rolls a fortune check for the character using a custom formula based on current fortune points.
   * Displays the result as a chat message with appropriate localization and flavor text.
   *
   * @async
   * @function
   * @returns {Promise<void>} Resolves when the roll message has been sent.
   */
  async rollFortune() {
    const currentFP = this.resources.fortune.value
    const formula = `1d6x + ${currentFP}`

    const roll = new Roll(formula)
    await roll.evaluate()
    const label = game.i18n.localize("CO.roll.fortune")
    const tooltip = await roll.getTooltip()

    const templateData = {
      actorId: this.parent.id,
      flavor: label,
      formula: formula,
      total: roll.total,
      tooltip: tooltip,
    }

    const content = await foundry.applications.handlebars.renderTemplate("systems/co2/templates/chat/fortune-roll-card.hbs", templateData)

    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this.parent }),
      content: content,
      rolls: [roll],
      flags: { co: { type: "fortune-roll" } },
    })
  }
}
