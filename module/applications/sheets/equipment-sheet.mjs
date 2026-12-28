import CoBaseItemSheet from "./base-item-sheet.mjs"
import Utils from "../../helpers/utils.mjs"
import { buildMartialCategoryChoices } from "../../helpers/martial-category.mjs"

export default class CoEquipmentSheet extends CoBaseItemSheet {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["equipment"],
    position: {
      width: 600,
      height: 720,
    },
  }

  /** @override */
  static PARTS = {
    header: { template: "systems/co2/templates/items/shared/header.hbs" },
    tabs: { template: "templates/generic/tab-navigation.hbs" },
    description: { template: "systems/co2/templates/items/shared/description.hbs" },
    details: { template: "systems/co2/templates/items/equipment.hbs" },
    actions: {
      template: "systems/co2/templates/items/shared/actions.hbs",
      templates: [
        "systems/co2/templates/items/parts/conditions-part.hbs",
        "systems/co2/templates/items/parts/modifiers-part.hbs",
        "systems/co2/templates/items/parts/modifier.hbs",
        "systems/co2/templates/items/parts/resolvers-part.hbs",
        "systems/co2/templates/items/parts/resolver-part.hbs",
      ],
      scrollable: [".tab", ".action-body"],
    },
  }

  /** @override */
  static TABS = {
    primary: {
      tabs: [{ id: "description" }, { id: "details" }, { id: "actions" }],
      initial: "description",
      labelPrefix: "CO.sheet.tabs.equipment",
    },
  }

  #actionTabSelected = null

  /** @inheritDoc */
  async _onRender(context, options) {
    await super._onRender(context, options)
    this._filterInputDiceValue()
    this._equipmentTypeUpdateListener()
  }

  /** @override */
  async _prepareContext() {
    const context = await super._prepareContext()
    context.resolverSystemFields = this.document.system.schema.fields.actions.element.fields.resolvers.element.fields
    return context
  }

  /** @override */
  async _preparePartContext(partId, context, options) {
    await super._preparePartContext(partId, context, options)
    const doc = this.document
    switch (partId) {
      case "description":
        break

      case "details":
        // Select options
        const { martialTrainingsWeapons, martialTrainingsArmors, martialTrainingsShields } = game.system.CONST
        const trainings = [martialTrainingsWeapons, martialTrainingsArmors, martialTrainingsShields]
        const category = doc.system._source.martialCategory
        const unknownLabel = game.i18n.format("CO.ui.unknownMartialCategory", { category })
        const [weaponsList, armorsList, shieldsList] = trainings.map((list) => buildMartialCategoryChoices(list, category, trainings.flat(), unknownLabel))
        context.martialTrainingsWeaponsList = weaponsList
        context.martialTrainingsArmorsList = armorsList
        context.martialTrainingsShieldsList = shieldsList

        // Select options
        const rawDamageType = doc.system._source?.damagetype ?? doc.system.damagetype ?? ""
        context.selectedDamageType = SYSTEM.DAMAGE_TYPE_ALIASES[rawDamageType] ?? rawDamageType
        context.choiceEquipmentSubTypes = SYSTEM.EQUIPMENT_SUBTYPES
        context.choiceEquipmentRarity = SYSTEM.EQUIPMENT_RARITY
        context.choiceDamageType = rawDamageType === "magic" ? { ...SYSTEM.DAMAGE_TYPES, magic: { id: "magic", label: "CO.damage.magic" } } : SYSTEM.DAMAGE_TYPES
        context.damageQualityChoices = Object.values(SYSTEM.DAMAGE_QUALITIES).map((q) => ({ value: q.id, label: q.label }))

        context.isWeapon = doc.system.isWeapon
        context.isArmor = doc.system.isArmor
        context.isShield = doc.system.isShield
        context.isMisc = doc.system.isMisc
        context.isConsumable = doc.system.isConsumable
        break

      case "actions":
        context.subtabs = this._prepareActionsTabs()
        break
    }
    if (CONFIG.debug.co2?.sheets) console.debug(Utils.log(`CoEquipmentSheet - context`), context)
    return context
  }

  _prepareActionsTabs() {
    if (!this.document.system.actions || this.document.system.actions.length === 0) return {}
    const tabs = {}
    for (const [actionId, action] of Object.entries(this.document.system.actions)) {
      if (!action) continue
      const tabId = `action-${actionId}`
      tabs[tabId] = {
        group: "actions",
        id: tabId,
        active: false,
        icon: "fa-solid fa-bolt",
        label: action.name || game.i18n.localize("CO.sheet.tabs.capacity.action"),
      }
    }
    if (this.#actionTabSelected && tabs[this.#actionTabSelected]) {
      tabs[this.#actionTabSelected].active = true
    } else {
      this.#actionTabSelected = "action-0"
      tabs[this.#actionTabSelected].active = true
    }

    return tabs
  }

  /** @inheritDoc */
  changeTab(tab, group, options) {
    super.changeTab(tab, group, options)
    if (group === "actions") {
      this.#onChangeActionTab(tab)
    }
  }

  /* Sauvegarde l'onglet d'action sélectionné */
  #onChangeActionTab(tab) {
    this.#actionTabSelected = tab
  }

  /**
   * Applies an input filter to remove unwanted patterns from user input.
   * Currently supports removing dice formula patterns (e.g., "2d6", "1D20") from input fields.
   *
   * @async
   * @param {Event} event The input event triggered by user interaction on the input field.
   * @param {HTMLInputElement} event.currentTarget The input element that triggered the event.
   * @param {HTMLInputElement} event.target Alternative reference to the input element.
   * @param {Object} event.currentTarget.dataset The dataset object containing filter configuration.
   * @param {string} event.currentTarget.dataset.filterType The type of filter to apply (e.g., "no-dice-formula").
   * @returns {Promise<void>}
   * @private
   */
  async _applyInputFilter(event) {
    // The existing filter (no filter apply on damage input but filterType exist (dice-formula)
    const FILTER_RULES = {
      "no-dice-formula": /([+-]?\s*\d*\s*[dD]\s*\d+\s*°?)/g,
    }
    const inputField = event.currentTarget || event.target
    const filterType = inputField.dataset.filterType
    const regex = FILTER_RULES[filterType] // Check if filter type exist in list

    if (regex) {
      let currentValue = inputField.value
      // Apply filter and remove value
      inputField.value = currentValue.replaceAll(regex, "")
    }
  }

  _equipmentTypeUpdateListener() {
    const subTypeSelector = this.element.querySelector('select[name="system.subtype"]')
    if (subTypeSelector) {
      subTypeSelector.removeEventListener("change", this._onChangeEquipmentType.bind(this))
      subTypeSelector.addEventListener("change", this._onChangeEquipmentType.bind(this))
    }
  }

  async _onChangeEquipmentType(event) {
    event.preventDefault()
    if (!this.isEditable) return
    const oldEquipmentType = event.target.value
    const newEquipmentType = this.item.system.subtype
    if (oldEquipmentType === newEquipmentType) return

    await this.item.update({
      system: {
        properties: {
          equipable: false,
          reloadable: false,
          stackable: false,
        },
        usage: {
          oneHand: false,
          twoHand: false,
        },
        range: null,
      },
    })
  }
}
