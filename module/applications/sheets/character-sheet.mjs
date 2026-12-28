import COBaseActorSheet from "./base-actor-sheet.mjs"
import { SYSTEM } from "../../config/system.mjs"
import Utils from "../../helpers/utils.mjs"
import { CoEditAbilitiesDialog } from "../../dialogs/edit-abilities-dialog.mjs"
import { COMiniCharacterSheet } from "./mini-character-sheet.mjs"

export default class COCharacterSheet extends COBaseActorSheet {
  static DEFAULT_OPTIONS = {
    classes: ["character"],
    position: {
      width: 840,
      height: 600,
    },
    window: {
      contentClasses: ["character-content"],
      resizable: true,
    },
    actions: {
      editAbilities: COCharacterSheet.#onEditAbilities,
      deleteItem: COCharacterSheet.#onDeleteItem,
      roll: COCharacterSheet.#onRoll,
      attack: COCharacterSheet._onUseAction,
      damage: COCharacterSheet._onUseAction,
      inventoryEquip: COCharacterSheet.#onEquippedToggle,
      toggleVersatileGrip: COCharacterSheet.#onToggleVersatileGrip,
      decreaseItem: COCharacterSheet.#onDecrease,
      decreaseCharge: COCharacterSheet.#onDecrease,
      increaseItem: COCharacterSheet.#onIncrease,
      increaseCharge: COCharacterSheet.#onIncrease,
      openMiniSheet: COCharacterSheet.#onOpenMiniSheet,
      rollFortune: COCharacterSheet.#onRollFortune,
      openCompanion: COCharacterSheet.#onOpenCompanion,
    },
  }

  /** @override */
  static PARTS = {
    header: { template: "systems/co2/templates/actors/character-header.hbs" },
    sidebar: { template: "systems/co2/templates/actors/character-sidebar.hbs", templates: ["systems/co2/templates/actors/shared/damage-traits.hbs"] },
    tabs: { template: "templates/generic/tab-navigation.hbs" },
    main: { template: "systems/co2/templates/actors/character-main.hbs", templates: ["systems/co2/templates/actors/shared/actions.hbs"] },
    inventory: { template: "systems/co2/templates/actors/character-inventory.hbs", templates: ["systems/co2/templates/actors/shared/inventory-sorting.hbs"] },
    paths: { template: "systems/co2/templates/actors/shared/paths.hbs", templates: ["systems/co2/templates/actors/shared/capacities-nopath.hbs"], scrollable: [""] },
    effects: { template: "systems/co2/templates/actors/shared/effects.hbs" },
    biography: { template: "systems/co2/templates/actors/character-biography.hbs" },
  }

  /** @override */
  static TABS = {
    primary: {
      tabs: [{ id: "main" }, { id: "inventory" }, { id: "paths" }, { id: "effects" }, { id: "biography" }],
      initial: "main",
      labelPrefix: "CO.sheet.tabs.character",
    },
  }

  /** @inheritDoc */
  async _onRender(context, options) {
    await super._onRender(context, options)

    // Affichage selon les permissions
    if (!this.isLimitedView) return

    const bioTab = this.element?.querySelector('.tab[data-tab="biography"]')
    if (bioTab) bioTab.classList.add("active")

    const bioPart = this.element?.querySelector('[data-application-part="biography"]')
    if (bioPart) bioPart.style.removeProperty("display")
  }

  /** @override */
  _configureRenderParts(options) {
    const parts = super._configureRenderParts(options)
    if (!this.isLimitedView) return parts
    const allowedParts = ["header", "sidebar", "biography"]
    const finalParts = Object.fromEntries(allowedParts.filter((partName) => parts[partName]).map((partName) => [partName, parts[partName]]))
    return finalParts
  }

  /** @override */
  async _prepareContext() {
    const context = await super._prepareContext()

    context.profiles = this.document.profiles
    for (const profile of context.profiles) {
      profile.enrichedTooltip = await foundry.applications.ux.TextEditor.implementation.enrichHTML(profile.system.description ?? "")
    }
    context.xpMax = this.document.system.attributes.xp.max
    context.xpSpent = await this.document.system.getSpentXP()
    context.xpLeft = await this.document.system.getAvailableXP()
    context.overloadMalus = this.document.malusFromArmor

    // Biographie et Apparence
    context.enrichedBiographyPublic = await foundry.applications.ux.TextEditor.implementation.enrichHTML(this.document.system.details.biography.public, { async: true })
    context.enrichedBiographyPrivate = await foundry.applications.ux.TextEditor.implementation.enrichHTML(this.document.system.details.biography.private, { async: true })
    context.enrichedAppearancePublic = await foundry.applications.ux.TextEditor.implementation.enrichHTML(this.document.system.details.appearance.public, { async: true })
    context.enrichedAppearancePrivate = await foundry.applications.ux.TextEditor.implementation.enrichHTML(this.document.system.details.appearance.private, { async: true })

    context.hasBiographyPublic = !!this.document.system.details.biography.public?.trim()
    context.hasBiographyPrivate = !!this.document.system.details.biography.private?.trim()
    context.hasAppearancePublic = !!this.document.system.details.appearance.public?.trim()
    context.hasAppearancePrivate = !!this.document.system.details.appearance.private?.trim()

    context.biographyMiscExpanded = Utils.getExpandedState(`co-${this.document.id}-biography-misc`)
    context.biographyBioExpanded = Utils.getExpandedState(`co-${this.document.id}-biography-bio`)
    context.biographyAppearanceExpanded = Utils.getExpandedState(`co-${this.document.id}-biography-appearance`)

    // Select options
    context.choiceAbilities = SYSTEM.ABILITIES
    context.choiceSize = SYSTEM.SIZES

    // Compagnons : lus directement depuis system.companions (tableau d'UUID de Rencontres)
    context.companions = this.actor.system.companions
      .map((uuid) => fromUuidSync(uuid))
      .filter((actor) => actor)
      .map((actor) => ({ uuid: actor.uuid, name: actor.name, img: actor.img }))
    context.hasCompanions = context.companions.length > 0

    if (CONFIG.debug.co2?.sheets) console.debug(Utils.log(`COCharacterSheet - context`), context)

    return context
  }

  // #region Actions

  /**
   * Action de diminution de charge ou de quantité
   * @param {PointerEvent} event The originating click event
   * @param {HTMLElement} target The capturing HTML element which defined a [data-action]
   */
  static async #onDecrease(event, target) {
    // Vérification du droit Owner
    if (!this.isEditable) return
    event.preventDefault()
    const item = this.document.items.get(target.dataset.itemId)
    if (target.dataset.action === "decreaseItem") {
      item.system.quantity.current -= 1
      await item.update({ "system.quantity.current": item.system.quantity.current })
    } else if (target.dataset.action === "decreaseCharge") {
      item.system.charges.current -= 1
      await item.update({ "system.charges.current": item.system.charges.current })
    }
  }

  /**
   * Action d'augmentation de charge ou de ressource
   * @param {PointerEvent} event The originating click event
   * @param {HTMLElement} target The capturing HTML element which defined a [data-action]
   */
  static async #onIncrease(event, target) {
    // Vérification du droit Owner
    if (!this.isEditable) return
    event.preventDefault()
    const item = this.document.items.get(target.dataset.itemId)
    if (target.dataset.action === "increaseItem") {
      // Si l'objet n'est pas empilable, on ne peut pas augmenter la quantité
      if (!item.system.properties.stackable) return
      item.system.quantity.current += 1
      await item.update({ "system.quantity.current": item.system.quantity.current })
    } else if (target.dataset.action === "increaseCharge") {
      if (item.system.charges.current >= item.system.charges.max) return
      item.system.charges.current += 1
      await item.update({ "system.charges.current": item.system.charges.current })
    }
  }

  /**
   * Ouvrir la mini-feuille (header + main/actions) dans une nouvelle fenêtre
   * @param {PointerEvent} event
   * @param {HTMLElement} target
   */
  static async #onOpenMiniSheet(event, target) {
    // Vérification du droit Owner
    if (!this.isEditable) return
    event.preventDefault()
    const miniSheet = new COMiniCharacterSheet({ document: this.document })
    return miniSheet.render(true)
  }

  /**
   * Ouvre la fiche d'un compagnon lié à ce Personnage
   * @param {PointerEvent} event
   * @param {HTMLElement} target
   */
  static async #onOpenCompanion(event, target) {
    event.preventDefault()
    const uuid = target.dataset.companionUuid
    const companion = uuid ? await fromUuid(uuid) : null
    if (companion) companion.sheet.render(true)
  }

  /**
   * Handles the use effect event.
   *
   * @param {PointerEvent} event The originating click event
   * @param {HTMLElement} target The capturing HTML element which defined a [data-action]
   * @returns {Promise<void>} A promise that resolves when the effect activation is complete.
   */
  static async #onUseEffect(event, target) {
    // Vérification du droit Owner
    if (!this.isEditable) return
    event.preventDefault()
    const dataset = target.dataset
    const effectid = dataset.effect
    const action = dataset.actionType
    let activation
    if (action === "activate") {
      activation = await this.document.activateCOStatusEffect({ state: true, effectid })
    } else if (action === "unactivate") {
      activation = await this.document.activateCOStatusEffect({ state: false, effectid })
    }
  }

  /**
   * Arme polyvalente : bascule entre la tenir à une main par choix et la laisser s'adapter (deux mains si l'autre main est libre).
   * Seule la préférence est enregistrée, la prise en main reste déduite de ce que porte le personnage.
   * @param {PointerEvent} event The originating click event
   * @param {HTMLElement} target The capturing HTML element which defined a [data-action]
   */
  static async #onToggleVersatileGrip(event, target) {
    if (!this.isEditable) return
    event.preventDefault()
    const item = this.document.items.get(target.closest(".item")?.dataset.itemId)
    // L'autre main occupée impose la prise à une main : rien à basculer
    if (!item?.system.isVersatile || item.system.versatileState === "oneHandBusy") return
    await item.update({ "system.usage.preferOneHand": !item.system.usage.preferOneHand })
  }

  /**
   * Equip or unequip the equipment
   * @param {PointerEvent} event The originating click event
   * @param {HTMLElement} target The capturing HTML element which defined a [data-action]
   */
  static async #onEquippedToggle(event, target) {
    // Vérification du droit Owner
    if (!this.isEditable) return
    event.preventDefault()
    const itemId = target.closest(".item")?.dataset.itemId
    const bypassChecks = event.shiftKey
    await this.document.toggleEquipmentEquipped(itemId, bypassChecks)
  }

  /**
   * Delete the selected item
   * @param {PointerEvent} event The originating click event
   * @param {HTMLElement} target The capturing HTML element which defined a [data-action]
   */
  static async #onDeleteItem(event, target) {
    // Vérification du droit Owner
    if (!this.isEditable) return
    event.preventDefault()
    const li = target.closest(".item")
    const id = li.dataset.itemId
    const uuid = li.dataset.itemUuid
    const type = li.dataset.itemType
    if (!uuid) return
    switch (type) {
      case "path":
        await this.document.deletePath(uuid)
        break
      case "capacity":
        await this.document.deleteCapacity(uuid)
        break
      case "feature":
        await this.document.deleteFeature(uuid)
        break
      case "profile":
        await this.document.deleteProfile(uuid)
        break
      case "container":
        await this.document.deleteContainer(uuid)
        break
      default:
        await this.document.deleteEmbeddedDocuments("Item", [id])
    }
  }

  /**
   * Edit Abilities event handler
   * @param {PointerEvent} event The originating click event
   * @param {HTMLElement} target The capturing HTML element which defined a [data-action]
   */
  static async #onEditAbilities(event, target) {
    // Vérification du droit Owner
    if (!this.isEditable) return
    event.preventDefault()
    return new CoEditAbilitiesDialog({ actor: this.document }).render(true)
  }

  /**
   * Handle roll events
   * @param {PointerEvent} event The originating click event
   * @param {HTMLElement} target The capturing HTML element which defined a [data-action]
   */
  static #onRoll(event, target) {
    // Vérification du droit Owner
    if (!this.isEditable) return
    const dataset = target.dataset
    const type = dataset.rollType
    const rollTarget = dataset.rollTarget

    switch (type) {
      case "skillcheck":
        this.document.rollSkill(rollTarget)
        break
      case "combatcheck":
        // Handle combat check
        break
      default:
        // Handle other roll types
        break
    }
  }

  // #endregion

  /**
   * Handles the "roll fortune" event for the character sheet.
   * Prevents the default event behavior and triggers the actor's fortune roll.
   *
   * @private
   * @static
   * @param {Event} event The event object triggered by the user interaction.
   * @param {HTMLElement} target The target element associated with the event.
   * @returns {Promise<void>} Resolves when the fortune roll is complete.
   */
  static async #onRollFortune(event, target) {
    // Vérification du droit Owner
    if (!this.isEditable) return
    event.preventDefault()
    await this.actor.system.rollFortune()
  }

  // #region Drag-and-Drop Workflow

  /** @override */
  _onDragStart(event) {
    const target = event.currentTarget
    let dragData

    // Si c'est une action : dataset contient itemUuid et indice
    if (target.classList.contains("action")) {
      const { id } = foundry.utils.parseUuid(target.dataset.itemUuid)
      const indice = target.dataset.indice
      const item = this.document.items.get(id)
      // Get source (item uuid) and indice
      dragData = item.actions[indice].toDragData()
      dragData.name = item.name
      dragData.img = item.img
      dragData.actionName = item.actions[indice].actionName
      event.dataTransfer.setData("text/plain", JSON.stringify(dragData))
      return
    }
    // Si c'est une caractéristique : dataset contient itemUuid et indice
    if (target.classList.contains("ability-id")) {
      const type = "co.ability"
      const rollType = "skillcheck"
      const rollTarget = target.dataset.rollTarget
      dragData = {
        type,
        rollType,
        rollTarget,
      }
      event.dataTransfer.setData("text/plain", JSON.stringify(dragData))
      return
    }
    // Si c'est un item de l'inventaire, ajouter les informations de source pour le transfert
    if (target.dataset.itemId) {
      const item = this.actor.items.get(target.dataset.itemId)
      if (item) {
        dragData = item.toDragData()
        dragData.sourceTransfer = "character"
        dragData.sourceActorUuid = this.actor.uuid
        event.dataTransfer.setData("text/plain", JSON.stringify(dragData))
        return
      }
    }
    // Sinon dataset contient itemUuid, itemId, itemType
    super._onDragStart(event)
  }

  /** @override */
  async _onDrop(event) {
    // On récupère le type et l'uuid de l'item
    const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(event)
    if (foundry.utils.isEmpty(data)) return // Si pas de données, on ne fait rien
    if (foundry.utils.hasProperty(data, "source")) return
    const actor = this.actor
    const allowed = Hooks.call("dropActorSheetData", actor, this, data)
    if (allowed === false) return

    /**
     * A hook event that fires when some useful data is dropped onto a CharacterSheet.
     * @function dropCharacterSheetData
     * @memberof hookEvents
     * @param {Actor} actor      The Actor
     * @param {ActorSheet} sheet The ActorSheet application
     * @param {object} data      The data that has been dropped onto the sheet
     */
    if (Hooks.call("co.dropCharacterSheetData", actor, this, data) === false) return

    // Drop d'éléments de richesse
    if (data.type === "wealth" && data?.sourceTransfer === "encounter") {
      // La variable primaryType est Scene si l'item vient d'un token d'une scène, Actor s'il vient d'un acteur
      const { primaryType, primaryId } = foundry.utils.parseUuid(data.encounterUuid)
      const parts = data.encounterUuid.split(".")
      let encounter
      // Acteur du monde (Actor.id)
      if (primaryType === undefined) {
        encounter = game.actors.get(parts[1])
      }
      // Acteur d'un token (Scene.id.Token.id.Actor.id)
      if (primaryType === "Scene") {
        const tokenId = parts[3]
        encounter = fromUuidSync(`Scene.${primaryId}.Token.${tokenId}`).actor
      }
      // Si on ne trouve pas la rencontre, on ne fait rien
      if (!encounter) return false
      // Ajouter l'argent au personnage
      const wealthType = data.wealthType
      const value = data.value
      const currentWealth = Number(this.document.system.wealth[wealthType]?.value) || 0
      const newWealth = currentWealth + value
      await this.document.update({
        [`system.wealth.${wealthType}.value`]: newWealth,
      })
      // Supprimer l'argent de la rencontre
      await encounter.update({ [`system.wealth.${wealthType}.value`]: 0 })
      return true
    }

    if (data.type !== "Item") return
    // On récupère l'item de type COItem
    let item = await Item.implementation.fromDropData(data)

    // Gestion du transfert partiel avec SHIFT pour les équipements empilables
    const isShiftDrop = event.shiftKey
    const isStackableEquipment = item.type === SYSTEM.ITEM_TYPE.equipment.id && item.system.properties?.stackable

    // L'item vient d'une rencontre
    if (data?.sourceTransfer === "encounter") {
      // La variable primaryType est Scene si l'item vient d'un token d'une scène, Actor s'il vient d'un acteur
      // La variable id est l'id de l'item
      const { primaryType, primaryId, id } = foundry.utils.parseUuid(data.uuid)
      const parts = data.uuid.split(".")
      let encounter
      // Acteur du monde
      if (primaryType === "Actor") {
        encounter = game.actors.get(primaryId)
      }
      // Acteur d'un token
      if (primaryType === "Scene") {
        const tokenId = parts[3]
        encounter = fromUuidSync(`Scene.${primaryId}.Token.${tokenId}`).actor
      }
      if (encounter) {
        const sourceItem = encounter.items.get(id)
        // SHIFT + drop : transfert partiel d'une unité pour les objets empilables
        if (isShiftDrop && isStackableEquipment && sourceItem) {
          // Cloner l'item avec 1 unité AVANT de modifier la source
          item = item.clone({ "system.quantity.current": 1 }, { keepId: false })
          const newQuantity = sourceItem.system.quantity.current - 1
          if (newQuantity > 0) {
            // Décrémenter la quantité sur la source
            await sourceItem.update({ "system.quantity.current": newQuantity })
          } else {
            // Supprimer l'item si la quantité atteint 0
            await encounter.deleteEmbeddedDocuments("Item", [id])
          }
        } else {
          // Transfert complet : supprimer l'item de la source
          await encounter.deleteEmbeddedDocuments("Item", [id])
        }
      }
    }

    // L'item vient d'un personnage
    if (data?.sourceTransfer === "character" && data.sourceActorUuid) {
      // Ne pas traiter si c'est le même acteur
      if (data.sourceActorUuid !== this.actor.uuid) {
        const sourceActor = await fromUuid(data.sourceActorUuid)
        if (sourceActor) {
          const { id } = foundry.utils.parseUuid(data.uuid)
          const sourceItem = sourceActor.items.get(id)
          if (sourceItem) {
            // SHIFT + drop : transfert partiel d'une unité pour les objets empilables
            if (isShiftDrop && isStackableEquipment) {
              // Cloner l'item avec 1 unité AVANT de modifier la source
              item = item.clone({ "system.quantity.current": 1 }, { keepId: false })
              const newQuantity = sourceItem.system.quantity.current - 1
              if (newQuantity > 0) {
                // Décrémenter la quantité sur la source
                await sourceItem.update({ "system.quantity.current": newQuantity })
              } else {
                // Supprimer l'item si la quantité atteint 0
                await sourceActor.deleteEmbeddedDocuments("Item", [id])
              }
            } else {
              // Transfert complet : supprimer l'item de la source
              await sourceActor.deleteEmbeddedDocuments("Item", [id])
            }
          }
        }
      }
    }

    return this._onDropItem(event, item)
  }

  /** @override */
  async _onDropItem(event, item) {
    if (!this.actor.isOwner) return null

    // Dépôt sur la ligne d'un contenant : on range l'objet dedans (SHIFT = 1 unité)
    const containerUuid = this._getContainerDropTarget(event)
    if (containerUuid && item.type === SYSTEM.ITEM_TYPE.equipment.id) {
      return await this._dropItemInContainer(containerUuid, item, event.shiftKey)
    }

    // Dépôt hors d'un contenant : si l'objet venait d'un contenant, on l'en sort (SHIFT = 1 unité)
    if (item.type === SYSTEM.ITEM_TYPE.equipment.id && item.parent?.uuid === this.actor.uuid) {
      const source = this.actor.containers.find((c) => c.system.contents.includes(item.uuid))
      if (source) {
        await this._transferItem(item, source, null, event.shiftKey)
        return item
      }
    }

    if (this.actor.uuid === item.parent?.uuid) {
      const result = await this._onSortItem(event, item)
      return result?.length ? item : null
    }

    switch (item.type) {
      case SYSTEM.ITEM_TYPE.equipment.id:
        await this.actor.addEquipment(item)
        return true
      case SYSTEM.ITEM_TYPE.container.id:
        // Crée le contenant + copie ses objets sur l'acteur et re-cible les liens
        return await this.actor.addContainer(item)
      case SYSTEM.ITEM_TYPE.feature.id:
        return await this.actor.addFeature(item)
      case SYSTEM.ITEM_TYPE.profile.id:
        return await this.actor.addProfile(item)
      case SYSTEM.ITEM_TYPE.path.id:
        return await this.actor.addPath(item)
      case SYSTEM.ITEM_TYPE.capacity.id:
        // Soit on dépose n'importe où sur la feuille, soit on dépose dans une zone prévue pour y ajouter des 'sous-capacités' (dropZone)
        const isDropZone = await this.isDropZone(event)
        // Zone pour une sous capacité
        if (isDropZone) {
          // C'est une sous capacité on cherche la capacité parente
          let parentItem = event.target.closest(".item-list")
          let parentItemUuid = parentItem.dataset.itemUuid
          return await this.actor.addLinkedCapacity(item, parentItemUuid)
        } else {
          return await this.actor.addCapacity(item, null)
        }
      default:
        return false
    }
  }

  /** Vérifie si une balise parent à une classe 'dropzone'
   * @param {event} event
   * @returns {bool} true si oui false si non
   */
  async isDropZone(event) {
    if (event.target.tagName === "DIV" && event.target.classList.contains("dropzone")) return true // Si la balise elle même est une dropzone
    let parent = event.target.parentElement

    // Remontez dans l'arborescence DOM pour trouver un parent <div> avec la classe "dropzone"
    while (parent) {
      if (parent.tagName === "DIV" && parent.classList.contains("dropzone")) {
        return true
      }
      parent = parent.parentElement
    }
    return false
  }
  // #endregion
}
