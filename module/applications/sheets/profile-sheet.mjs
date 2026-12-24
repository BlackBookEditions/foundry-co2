import CoBaseItemSheet from "./base-item-sheet.mjs"
import { SYSTEM } from "../../config/system.mjs"
import Utils from "../../helpers/utils.mjs"

export default class CoProfileSheet extends CoBaseItemSheet {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["profile"],
    position: {
      width: 600,
      height: 720,
    },
  }

  static PARTS = {
    header: { template: "systems/co2/templates/items/shared/header.hbs" },
    tabs: { template: "templates/generic/tab-navigation.hbs" },
    description: { template: "systems/co2/templates/items/shared/description.hbs" },
    details: { template: "systems/co2/templates/items/profile.hbs", scrollable: [""] },
  }

  static TABS = {
    primary: {
      tabs: [{ id: "description" }, { id: "details" }],
      initial: "description",
      labelPrefix: "CO.sheet.tabs.profile",
    },
  }

  /** @inheritDoc */
  async _onRender(context, options) {
    await super._onRender(context, options)
    this._filterInputDiceValue()
  }

  /** @override */
  async _prepareContext() {
    const context = await super._prepareContext()

    // Tri alphabétique par libellé traduit
    const sortByLabel = (list) => [...list].sort((a, b) => game.i18n.localize(a.label).localeCompare(game.i18n.localize(b.label)))
    context.martialTrainingsWeaponsList = sortByLabel(game.system.CONST.martialTrainingsWeapons)
    context.martialTrainingsArmorsList = sortByLabel(game.system.CONST.martialTrainingsArmors)
    context.martialTrainingsShieldsList = sortByLabel(game.system.CONST.martialTrainingsShields)

    context.martialTrainingsWeapons = context.martialTrainingsWeaponsList.filter((i) => this.item.system.martialTrainingsWeapons[i.key] === true)
    context.martialTrainingsArmors = context.martialTrainingsArmorsList.filter((i) => this.item.system.martialTrainingsArmors[i.key] === true)
    context.martialTrainingsShields = context.martialTrainingsShieldsList.filter((i) => this.item.system.martialTrainingsShields[i.key] === true)

    let infosPaths = []
    for (const path of this.item.system.paths) {
      let item = await fromUuid(path)
      // Item could be null if the item has been deleted in the compendium
      if (item) {
        infosPaths.push(item.infos)
      }
    }
    context.paths = infosPaths

    let infosEquipment = []
    for (const uuid of this.item.system.equipment) {
      let item = await fromUuid(uuid)
      // Item could be null if the item has been deleted in the compendium
      if (item) infosEquipment.push({ uuid: item.uuid, name: item.name, img: item.img })
    }
    context.equipment = infosEquipment

    // Select options
    context.choiceProfileFamily = Object.fromEntries(Object.entries(SYSTEM.FAMILIES).map(([key, value]) => [key, value.label]))
    CoBaseItemSheet.populateModifierChoices(context)
    context.choiceModifierGroups = SYSTEM.MODIFIERS.MODIFIERS_CHOICE_GROUP

    if (CONFIG.debug.co2?.sheets) console.debug(Utils.log(`CoProfileSheet - context`), context)
    return context
  }
}
