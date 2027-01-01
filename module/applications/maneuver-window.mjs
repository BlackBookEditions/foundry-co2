import { SYSTEM } from "../config/system.mjs"
import ManeuverHandler from "../helpers/maneuver-handler.mjs"

const { HandlebarsApplicationMixin } = foundry.applications.api

/** Attaques utilisables : au contact, à distance ou magique si le MJ le valide (COF2 p. 218) */
const ATTACK_TYPES = [
  { id: "melee", label: "CO.combat.long.melee" },
  { id: "ranged", label: "CO.combat.long.ranged" },
  { id: "magical", label: "CO.combat.long.magic" },
]

/** Écrit un modificateur avec son signe */
const signed = (value) => (value > 0 ? `+${value}` : String(value))

/**
 * Fenêtre des manœuvres de combat d'un acteur : choix de la manœuvre, options utiles et total détaillé.
 * La cible est celle de l'utilisateur, suivie en direct.
 * @extends {HandlebarsApplicationMixin(ApplicationV2)}
 */
export default class COManeuverWindow extends HandlebarsApplicationMixin(foundry.applications.api.ApplicationV2) {
  /**
   * @param {object} options
   * @param {COActor} options.actor L'attaquant.
   * @param {string} [options.maneuverId] Manœuvre sélectionnée à l'ouverture, la première par défaut.
   */
  constructor({ actor, maneuverId, ...options }) {
    super(options)
    this.actor = actor
    this.maneuverId = ManeuverHandler.get(maneuverId)?.id ?? game.system.CONST.maneuvers[0]?.id
  }

  /** Icône des boutons qui ouvrent la fenêtre */
  static ICON = "fa-solid fa-hand-fist"

  /** @override */
  static DEFAULT_OPTIONS = {
    tag: "form",
    classes: ["co", "maneuver-window"],
    position: { width: 480, height: "auto" },
    window: { icon: COManeuverWindow.ICON, contentClasses: ["standard-form"] },
    form: { handler: COManeuverWindow.#onSubmit },
    actions: {
      selectManeuver: COManeuverWindow.#onSelectManeuver,
      resetAttempts: COManeuverWindow.#onResetAttempts,
    },
  }

  /** @override */
  static PARTS = {
    maneuvers: { template: "systems/co2/templates/maneuver/maneuvers.hbs" },
    options: { template: "systems/co2/templates/maneuver/options.hbs" },
    summary: { template: "systems/co2/templates/maneuver/summary.hbs" },
    footer: { template: "templates/generic/form-footer.hbs" },
  }

  /** Un module de contenu déclare-t-il des manœuvres ? */
  static get isAvailable() {
    return game.system.CONST.maneuvers?.length > 0
  }

  /**
   * Ouvre la fenêtre d'un acteur, ou ramène au premier plan celle qui est déjà ouverte.
   * @param {COActor} actor
   * @param {object} [options={}]
   * @param {string} [options.maneuverId] Manœuvre à sélectionner.
   */
  static open(actor, { maneuverId } = {}) {
    if (!COManeuverWindow.isAvailable) return
    const id = `co-maneuver-${actor.uuid.replaceAll(".", "-")}`
    const current = foundry.applications.instances.get(id)
    if (!current) return new COManeuverWindow({ id, actor, maneuverId }).render({ force: true })
    if (ManeuverHandler.get(maneuverId)) current.maneuverId = maneuverId
    current.render()
    current.bringToFront()
  }

  /** Options choisies, conservées quand on change de manœuvre. @type {import("../helpers/maneuver-handler.mjs").ManeuverOptions} */
  choices = { attackType: "melee", freeModifier: 0 }

  /** Écouteurs des changements de cible et de compteur, pour les retirer à la fermeture */
  #hooks = []

  /** @override */
  get title() {
    return game.i18n.format("CO.maneuver.title", { name: this.actor.name })
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options)
    const maneuver = ManeuverHandler.get(this.maneuverId)
    const target = ManeuverHandler.getTarget(this.actor)
    const prepared = ManeuverHandler.prepare(this.actor, maneuver, target, this.choices)
    const bludgeoning = this.choices.bludgeoning ?? ManeuverHandler.hasBludgeoningWeapon(this.actor)
    const isMelee = this.choices.attackType === "melee"

    return Object.assign(context, {
      target,
      maneuvers: game.system.CONST.maneuvers.map((entry) => this.#prepareTile(entry, target)),
      choices: this.choices,
      attackTypes: ATTACK_TYPES.map((type) => ({ ...type, checked: type.id === this.choices.attackType })),
      effects: maneuver.choices?.map((choice, index) => ({
        ...choice,
        checked: maneuver.choices.some(({ id }) => id === this.choices.choice) ? choice.id === this.choices.choice : index === 0,
      })),
      showFinesse: isMelee,
      showQuadruped: maneuver.quadrupedModifier !== undefined,
      showCornered: Boolean(maneuver.push),
      showBludgeoning: Boolean(prepared.knockout),
      bludgeoning,
      description: maneuver.description,
      rows: [
        { label: `CO.combat.long.${prepared.combatKey}`, value: signed(prepared.attack) },
        ...prepared.modifiers.map(({ id, value }) => ({ label: `CO.maneuver.modifiers.${id}`, value: signed(value) })),
      ],
      formula: `${prepared.formula} ${signed(prepared.attack + prepared.total)}`,
      attempts: prepared.attempts,
      canResetAttempts: prepared.attempts > 0 && game.user.isGM,
      hints: this.#prepareHints(prepared),
      buttons: [{ type: "submit", icon: "fa-solid fa-dice-d20", label: "CO.maneuver.roll", disabled: !target }],
    })
  }

  /**
   * Tuile d'une manœuvre, avec son modificateur contre la cible actuelle.
   * @param {import("../helpers/maneuvers.mjs").Maneuver} maneuver
   * @param {import("../helpers/maneuver-handler.mjs").ManeuverTarget|null} target
   */
  #prepareTile(maneuver, target) {
    const { total } = ManeuverHandler.prepare(this.actor, maneuver, target, { ...this.choices, finesse: false, freeModifier: 0 })
    return { ...maneuver, selected: maneuver.id === this.maneuverId, total: signed(total) }
  }

  /**
   * Précisions sur l'effet, selon la cible.
   * @param {object} prepared Résultat de ManeuverHandler.prepare.
   * @returns {string[]}
   */
  #prepareHints({ distance, canHold, knockout }) {
    const hints = []
    if (distance) hints.push(game.i18n.format("CO.maneuver.pushDistanceCornered", { distance }))
    if (canHold) hints.push(game.i18n.localize("CO.maneuver.holdHint"))
    if (knockout)
      hints.push(game.i18n.format("CO.maneuver.knockoutHint", { ability: game.i18n.localize(`CO.abilities.long.${knockout.ability}`), difficulty: knockout.difficulty }))
    return hints
  }

  /** @override */
  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options)
    // Changer de cible déclenche deux événements : un seul rendu suffit
    const refresh = foundry.utils.debounce(() => this.rendered && this.render(), 50)
    const listen = (name, callback) => this.#hooks.push([name, Hooks.on(name, callback)])
    listen("targetToken", (user) => user.isSelf && refresh())
    listen("updateCombatant", refresh)
    listen("updateActor", refresh)
  }

  /** @override */
  async _onRender(context, options) {
    await super._onRender(context, options)
    for (const tile of this.element.querySelectorAll(".maneuver-tile")) tile.ondragstart = this.#onDragStart.bind(this)
  }

  /** @override */
  _onClose(options) {
    super._onClose(options)
    for (const [name, id] of this.#hooks) Hooks.off(name, id)
    this.#hooks = []
  }

  /** @override */
  _onChangeForm(formConfig, event) {
    super._onChangeForm(formConfig, event)
    this.#readForm()
    // Le pied de fenêtre n'est pas redessiné : le clic qui valide un champ doit encore trouver son bouton
    this.render({ parts: event.target.name === "attackType" ? ["maneuvers", "options", "summary"] : ["maneuvers", "summary"] })
  }

  /** Lit les options affichées. Celles que la manœuvre n'affiche pas gardent leur valeur. */
  #readForm() {
    const data = new foundry.applications.ux.FormDataExtended(this.element).object
    Object.assign(this.choices, data, { freeModifier: Number(data.freeModifier) || 0 })
  }

  /** Glisser une tuile dans la barre de macros. */
  #onDragStart(event) {
    const maneuver = ManeuverHandler.get(event.currentTarget.dataset.maneuver)
    event.dataTransfer.setData("text/plain", JSON.stringify({ type: "co.maneuver", id: maneuver.id, name: game.i18n.localize(maneuver.label), img: maneuver.img }))
  }

  /**
   * @this {COManeuverWindow}
   * @param {PointerEvent} _event
   * @param {HTMLElement} target
   */
  static #onSelectManeuver(_event, target) {
    this.maneuverId = target.dataset.maneuver
    this.render()
  }

  /** @this {COManeuverWindow} */
  static async #onResetAttempts() {
    const target = ManeuverHandler.getTarget(this.actor)
    if (target) await ManeuverHandler.resetAttempts(ManeuverHandler.getCombatant(target.actor, target.tokenId), this.maneuverId)
  }

  /** @this {COManeuverWindow} */
  static async #onSubmit() {
    this.#readForm()
    const message = await this.actor.rollManeuver(this.maneuverId, this.choices)
    if (message) await this.close()
  }
}
