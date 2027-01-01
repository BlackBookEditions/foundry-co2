import { SYSTEM } from "../../config/system.mjs"
import { getDamageTargetLabel } from "../../config/damage.mjs"
import { Modifier } from "./modifier.mjs"
import Utils from "../../helpers/utils.mjs"

/**
 * Subtype : "customEffect"
 * statuses : liste de string contenant les nom des conditionState à appliquer cf CUSTOM_STATUS_EFFECT.XXX.id
 * unit : type d'unité de mesure de temps (round/seconde)
 * duration : Nombre d'unités de temps à compter (ex : 5 round, 60 secondes etc.)
 * modifiers : Liste des modifiers à appliquer sur l'acteur (buff/debuff)
 * Formula: Formule de calcul des dommages ou du soin
 */
export default class CustomEffectData extends foundry.abstract.DataModel {
  static defineSchema() {
    const fields = foundry.data.fields
    const requiredInteger = { required: true, nullable: false, integer: true }
    return {
      name: new fields.StringField({ required: true }),
      source: new fields.DocumentUUIDField(),
      statuses: new fields.ArrayField(new fields.StringField({ required: false })),
      unit: new fields.StringField({ required: true, choices: SYSTEM.COMBAT_UNITE, initial: SYSTEM.COMBAT_UNITE.round.id }),
      duration: new fields.StringField({ required: true, initial: 0 }),
      startedAt: new fields.NumberField({ ...requiredInteger, initial: 0 }),
      previousRound: new fields.NumberField({ ...requiredInteger, initial: 0 }),
      remainingTurn: new fields.NumberField({ ...requiredInteger, initial: 0 }), // Au cas ou le mj reviens en arriere il faut verifier qu'on applique pas 2 fois les actions
      modifiers: new fields.ArrayField(new fields.EmbeddedDataField(Modifier)),
      formulaType: new fields.StringField({ required: true, choices: SYSTEM.RESOLVER_FORMULA_TYPE, initial: "damage" }),
      formula: new fields.StringField({ required: false }),
      elementType: new fields.StringField({ required: false }),
      slug: new fields.StringField({ required: true }),
    }
  }

  /**
   * Nom de l'effet suivi de sa durée, par exemple « Distrait (1 round restant) »
   * @returns {string}
   */
  get summary() {
    let duration
    if (this.unit === SYSTEM.COMBAT_UNITE.unlimited.id) duration = game.i18n.localize("CO.resolver.summary.duration.unlimited")
    else if (this.unit === SYSTEM.COMBAT_UNITE.combat.id) duration = game.i18n.localize("CO.customEffect.untilCombatEnd")
    else duration = game.i18n.format(this.remainingTurn > 1 ? "CO.customEffect.remainingRounds" : "CO.customEffect.remainingRound", { count: this.remainingTurn })
    return `${this.name} (${duration})`
  }

  /**
   * Génère un tooltip à partir d'un customEffect
   * @returns {string} Renvoi un tooltip à afficher
   */
  get tooltip() {
    try {
      const source = this.source ? fromUuidSync(this.source) : null
      let tip = `${game.i18n.localize("CO.ui.duration")} : `
      if (this.unit === SYSTEM.COMBAT_UNITE.round.id || this.unit === SYSTEM.COMBAT_UNITE.second.id) tip += `${this.duration} `
      tip += `${game.i18n.localize(SYSTEM.COMBAT_UNITE[this.unit].label)}<br />`
      if (this.unit !== SYSTEM.COMBAT_UNITE.combat.id && this.unit !== SYSTEM.COMBAT_UNITE.unlimited.id)
        tip += `${game.i18n.localize("CO.ui.remainingRound")} : ${this.remainingTurn}<br />`
      if (this.formula && this.formula !== "") {
        if (this.formulaType === "damage") tip += `${game.i18n.localize("CO.customEffect.damage")} : ${this.formula}`
        else if (this.formulaType === "heal") tip += `${game.i18n.localize("CO.customEffect.heal")} : ${this.formula}`
      }
      if (this.elementType && this.elementType !== "") {
        const elementType = SYSTEM.DAMAGE_TYPE_ALIASES[this.elementType] ?? this.elementType
        const label = SYSTEM.DAMAGE_TYPES[elementType]?.label ?? SYSTEM.CUSTOM_EFFECT_ELEMENT?.[elementType]?.label ?? `CO.customEffect.${elementType}`
        tip += ` ${game.i18n.localize(label)} `
      }
      if (this.formula && this.formula !== "") tip += `<br />`
      if (this.statuses && this.statuses.length > 0) {
        tip += "Statuts : "
        for (let i = 0; i < this.statuses.length; i++) {
          // Un état peut venir d'un module de contenu : son nom est celui de sa déclaration
          const status = CONFIG.statusEffects.find(({ id }) => id === this.statuses[i])
          tip += `${game.i18n.localize(status?.name ?? `CO.customStatus.${this.statuses[i]}`)} `
        }
      }
      if (this.modifiers && this.modifiers.length > 0) {
        for (const modifier of this.modifiers) {
          tip += ` ${CustomEffectData.#describeModifier(modifier)}<br />`
        }
      }
      tip += "<br />"
      const sourceParts = this.sourceParts
      if (sourceParts.item) {
        tip += `par ${sourceParts.item.name} `
      }
      if (sourceParts.actor) {
        tip += `de ${sourceParts.actor.name}`
      }
      return tip
    } catch (e) {
      console.warn("CustomEffectData - get tooltip", e)
      throw e
    }
  }

  /**
   * Décrit un modificateur pour l'infobulle. Une cible inconnue est affichée telle quelle : une erreur ici empêcherait d'ouvrir la fiche.
   * @param {Modifier} modifier
   * @returns {string}
   */
  static #describeModifier({ subtype, target, value }) {
    const { damageReduction, damageResistance, damageImmunity, damageVulnerability } = SYSTEM.MODIFIERS_SUBTYPE
    const withoutValue = [damageResistance.id, damageImmunity.id, damageVulnerability.id].includes(subtype)
    const isDamageDefense = withoutValue || subtype === damageReduction.id

    // « magic » désigne une propriété des DM pour une défense, et l'attaque magique pour les autres modificateurs
    const targetLabel = (isDamageDefense ? getDamageTargetLabel(target) : undefined) ?? SYSTEM.MODIFIERS_TARGET[target]?.label ?? target ?? ""
    const description = `${game.i18n.localize(SYSTEM.MODIFIERS_SUBTYPE[subtype]?.label ?? subtype ?? "")} - ${game.i18n.localize(targetLabel)}`
    return withoutValue ? description : `${description} : ${value}`
  }

  /**
   * Résout l'acteur et l'objet (item) à partir du UUID source du CustomEffect.
   * Prend en charge :
   * - Acteur du monde (UUID commençant par "Actor")
   * - Acteur d'un token de scène (UUID commençant par "Scene")
   *
   * @returns {{ actor: Actor|null, item: Item|null }} L'acteur et l'item résolus, ou null si introuvables.
   * @see foundry.utils.parseUuid
   */
  get sourceParts() {
    let actor
    let item

    if (this.source) {
      const { primaryType, primaryId, id } = foundry.utils.parseUuid(this.source)
      // Acteur du monde
      if (primaryType === "Actor") {
        actor = game.actors.get(primaryId)
      }
      const parts = this.source.split(".")
      // Acteur d'un token
      if (primaryType === "Scene") {
        const tokenId = parts[3]
        actor = fromUuidSync(`Scene.${primaryId}.Token.${tokenId}`).actor
      }
      // Une manœuvre de combat a pour source l'acteur lui-même : aucun item
      item = actor?.items.get(id)
    }
    return { actor, item }
  }

  /** @override */
  prepareBaseData() {
    super.prepareBaseData()
    this.slug = this.parent.name.slugify({ strict: true })
  }

  /**
   * Fonction qui va provoquer la mise en place d'un custom Effect sur le client donné s'il est dans la liste
   * @param {*} data : Ensemble des données transmises par packet via le socket
   * @param {*} data.userId: game.user.id,
   * @param {CustomEffectData} data.ce CustomEffetcs à appliquer
   * @param {string} data.ce.nom Nom de l'item source
   * @param {string} data.ce.source UUID de l'item source
   * @param {string} data.ce.statuses: liste des status à appliquer
   * @param {int} data.ce.duration this.additionalEffect.duration
   * @param {string} data.ce.unit this.additionalEffect.unit
   * @param {string} data.ce.formule: ce.formule,
   * @param {string} data.ce.elementType: this.additionalEffect.elementType,
   * @param {Modifier} data.ce.modifiers: liste de modifiers,
   * @param {Set<int>} data.ce.targets: uuidList,
   */

  /**
   * Gère l'application d'un effet personnalisé à un ensemble d'acteurs cibles.
   * Cette méthode est exécutée uniquement si l'utilisateur actuel est un Maître de Jeu (MJ).
   *
   * @param {Object} data Les données nécessaires pour gérer l'effet personnalisé.
   * @param {Object} data.ce Les données de l'effet personnalisé utilisées pour créer l'effet.
   * @param {Array<string>} data.targets Un tableau de UUID représentant les acteurs cibles.
   */
  static async handle(data) {
    if (game.user.isGM) {
      if (CONFIG.debug.co2?.actions) console.debug(Utils.log(`CustomEffectData - handle data`), data)
      // Création de l'effet
      const ce = CustomEffectData.createFromCE(data.ce)
      if (CONFIG.debug.co2?.actions) console.debug(Utils.log(`CustomEffectData - handle ce`), ce)
      for (const target of data.targets) {
        const actor = fromUuidSync(target)
        await actor.applyCustomEffect(ce)
      }
    }
  }

  /**
   * Handles the application of a custom effect to multiple target actors.
   *
   * @param {Object} options The options object.
   * @param {Object} options.ce The custom effect configuration object to be applied.
   * @param {string[]} options.targets An array of UUID strings representing the target actors.
   * @returns {Promise<void>} A promise that resolves when all custom effects have been applied to the targets.
   * @private
   * @static
   * @async
   */
  static async _handleQueryApplyCustomEffect({ ce, targets } = {}) {
    const customEffect = CustomEffectData.createFromCE(ce)
    for (const target of targets) {
      const actor = fromUuidSync(target)
      await actor.applyCustomEffect(customEffect)
    }
  }

  /**
   * Reconstruit un CustomEffectData à partir des données reçues par une requête : un joueur passe par le MJ pour poser un
   * effet sur une cible.
   * Toutes les données sont passées au constructeur : un champ absent reprendrait sa valeur par défaut (un soin deviendrait
   * des dommages), et un modificateur ajouté après coup ne serait pas enregistré sur l'acteur.
   *
   * @param {object} ce Les données de l'effet, sérialisées.
   * @returns {CustomEffectData}
   */
  static createFromCE(ce) {
    return new CustomEffectData(foundry.utils.deepClone(ce))
  }
}
