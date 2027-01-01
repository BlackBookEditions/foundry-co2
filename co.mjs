// Configuration
import { SYSTEM } from "./module/config/system.mjs"
globalThis.SYSTEM = SYSTEM

export * as elements from "./module/elements/_module.mjs"

// Import modules
import * as models from "./module/models/_module.mjs"
import * as documents from "./module/documents/_module.mjs"
import * as applications from "./module/applications/_module.mjs"
import * as helpers from "./module/helpers/_module.mjs"
import CoChat from "./module/chat.mjs"

Hooks.once("init", async function () {
  console.info(SYSTEM.ASCII)
  console.info(helpers.Utils.log("Initializing..."))

  globalThis.cof = game.system
  game.system.CONST = SYSTEM

  // Expose the system API
  game.system.api = {
    applications,
    models,
    documents,
    helpers,
    macros: helpers.Macros,
    CoChat,
  }

  // Actor
  CONFIG.Actor.documentClass = documents.COActor

  CONFIG.Actor.dataModels = {
    ...(CONFIG.Actor.dataModels ?? {}),
    character: models.CharacterData,
    encounter: models.EncounterData,
  }

  foundry.documents.collections.Actors.unregisterSheet("core", foundry.appv1.sheets.ActorSheet)
  foundry.documents.collections.Actors.registerSheet(SYSTEM.ID, applications.CharacterSheet, { types: ["character"], makeDefault: true, label: "CO.sheet.character" })
  foundry.documents.collections.Actors.registerSheet(SYSTEM.ID, applications.EncounterSheet, { types: ["encounter"], makeDefault: true, label: "CO.sheet.encounter" })

  // Item
  CONFIG.Item.documentClass = documents.COItem

  CONFIG.Item.dataModels = {
    capacity: models.CapacityData,
    container: models.ContainerData,
    equipment: models.EquipmentData,
    feature: models.FeatureData,
    profile: models.ProfileData,
    path: models.PathData,
    attack: models.AttackData,
  }

  foundry.documents.collections.Items.unregisterSheet("core", foundry.appv1.sheets.ItemSheet)
  foundry.documents.collections.Items.registerSheet(SYSTEM.ID, applications.AttackSheet, { types: ["attack"], makeDefault: true, label: "CO.sheet.attack" })
  foundry.documents.collections.Items.registerSheet(SYSTEM.ID, applications.CapacitySheet, { types: ["capacity"], makeDefault: true, label: "CO.sheet.capacity" })
  foundry.documents.collections.Items.registerSheet(SYSTEM.ID, applications.ContainerSheet, { types: ["container"], makeDefault: true, label: "CO.sheet.container" })
  foundry.documents.collections.Items.registerSheet(SYSTEM.ID, applications.EquipmentSheet, { types: ["equipment"], makeDefault: true, label: "CO.sheet.equipment" })
  foundry.documents.collections.Items.registerSheet(SYSTEM.ID, applications.FeatureSheet, { types: ["feature"], makeDefault: true, label: "CO.sheet.feature" })
  foundry.documents.collections.Items.registerSheet(SYSTEM.ID, applications.PathSheet, { types: ["path"], makeDefault: true, label: "CO.sheet.path" })
  foundry.documents.collections.Items.registerSheet(SYSTEM.ID, applications.ProfileSheet, { types: ["profile"], makeDefault: true, label: "CO.sheet.profile" })

  // Chat
  CONFIG.ChatMessage.documentClass = documents.COChatMessage

  CONFIG.ChatMessage.dataModels = {
    base: models.BaseMessageData,
    action: models.ActionMessageData,
    check: models.CheckMessageData,
    item: models.ItemMessageData,
    heal: models.HealMessageData,
    skill: models.SkillMessageData,
    save: models.SaveMessageData,
  }

  // Status Effects
  // Un module de contenu peut ajouter les siens. Propriété propre à co2 : `skillModifiers` ([{ target, value }]), proposés dans la fenêtre des tests de caractéristique.
  CONFIG.statusEffects = SYSTEM.STATUS_EFFECT

  // Dice system configuration
  CONFIG.Dice.rolls.push(documents.CORoll, documents.COSkillRoll, documents.COAttackRoll, documents.COHealRoll)

  // Queries
  CONFIG.queries["co2.updateMessageAfterLuck"] = documents.COChatMessage._handleQueryUpdateMessageAfterLuck
  CONFIG.queries["co2.updateMessageAfterOpposedRoll"] = documents.COChatMessage._handleQueryUpdateMessageAfterOpposedRoll
  CONFIG.queries["co2.updateMessageAfterSavedRoll"] = documents.COChatMessage._handleQueryUpdateMessageAfterSavedRoll
  CONFIG.queries["co2.updateTargetResults"] = documents.COChatMessage._handleQueryUpdateTargetResults
  CONFIG.queries["co2.applyCustomEffect"] = models.CustomEffectData._handleQueryApplyCustomEffect
  CONFIG.queries["co2.actorHeal"] = documents.COActor._handleQueryHeal
  CONFIG.queries["co2.actorHealSingleTarget"] = documents.COActor._handleQueryHealSingleTarget
  CONFIG.queries["co2.actorDamage"] = documents.COActor._handleQueryDamage
  CONFIG.queries["co2.actorDamageSingleTarget"] = documents.COActor._handleQueryDamageSingleTarget

  CONFIG.queries["co2.recordManeuverAttempt"] = helpers.ManeuverHandler._handleQueryRecordAttempt
  CONFIG.queries["co2.endManeuverEffect"] = helpers.ManeuverHandler._handleQueryEndEffect

  helpers.registerHandlebarsHelpers()
  helpers.registerSystemSettings()
  helpers.setupTextEnrichers()

  // Load Martial Training
  if (!game.system.CONST.martialTrainingsWeapons) {
    game.system.CONST.martialTrainingsWeapons = []
  }
  if (!game.system.CONST.martialTrainingsArmors) {
    game.system.CONST.martialTrainingsArmors = []
  }
  if (!game.system.CONST.martialTrainingsShields) {
    game.system.CONST.martialTrainingsShields = []
  }

  // Postures défensives : manœuvre propre à COF2, apportée par un module de contenu (cf. cof2-base).
  // Chaque entrée décrit le bouton de la barre d'outils des fiches : { id, icon, activateLabel, deactivateLabel }, le statut lui-même étant une entrée ordinaire de CONFIG.statusEffects.
  if (!game.system.CONST.defenseStances) {
    game.system.CONST.defenseStances = []
  }

  // Manœuvres de combat : propres à chaque univers, apportées par un module de contenu (cf. cof2-base).
  // Chaque entrée est décrite par le type Maneuver de module/helpers/maneuvers.mjs. Le test est lancé par COActor#rollManeuver.
  if (!game.system.CONST.maneuvers) {
    game.system.CONST.maneuvers = []
  }

  // Actions de repos : les règles de récupération sont propres à chaque univers, les boutons sont donc
  // apportés par un module de contenu (cf. cof2-base). Chaque entrée décrit le bouton de la barre  d'outils des fiches et l'action à exécuter : { id, icon, label, handler(actor) }.
  // La mécanique elle-même (CharacterData#useRecovery) reste dans le système.
  if (!game.system.CONST.restActions) {
    game.system.CONST.restActions = []
  }

  // Objets de départ copiés sur tout nouveau personnage : ils dépendent de l'univers et sont donc déclarés par un module de contenu (cf. cof2-base, qui y met Mains nues et Support).
  // Chaque entrée est l'UUID d'un objet de compendium.
  if (!game.system.CONST.baseItems) {
    game.system.CONST.baseItems = []
  }

  // Devises : par défaut fantasy (or/argent/cuivre, hypothèse COF2). Un module d'univers peut remplacer
  // l'ensemble à son hook init (cf. coc2-base « $ », cth-base) via game.system.CONST.CURRENCY. Le schéma wealth des acteurs lit cette valeur à la première préparation de document (setup/ready), donc après
  // tous les init de modules. Toujours défini par config/system.mjs — ce garde-fou ne fait que documenter le contrat, homogène avec les overlays voisins.
  if (!game.system.CONST.CURRENCY) {
    game.system.CONST.CURRENCY = SYSTEM.CURRENCY
  }

  // Règles propres à un univers, activées par un module de contenu (cf. cof2-base). Les mécaniques restent dans le système — relance des jets, application des dommages, récupération — seule leur
  // disponibilité est conditionnée. L'ordre de l'Object.assign préserve les valeurs qu'un module chargé avant le système aurait déjà posées.
  game.system.CONST.rules = Object.assign({ luckPoints: false, recoveryPoints: false, tempDamage: false, cof2Critical: false, minDamageAfterDr: false }, game.system.CONST.rules)

  // Combat tracker
  if (game.settings.get("co2", "usevarInit")) {
    CONFIG.Combat.initiative = {
      formula: "1d6x + @combat.init.value",
      decimals: 0,
    }
  } else {
    CONFIG.Combat.initiative = {
      formula: "@combat.init.value",
      decimals: 0,
    }
  }
  CONFIG.Combat.documentClass = documents.CombatCO
  // Un round dure 6s
  CONFIG.time.roundTime = 6

  // Add a custom sidebar tab
  CONFIG.ui.sidebar.TABS.co = {
    active: false,
    icon: `co`,
    tooltip: `Chroniques Oubliées`,
  }
  CONFIG.ui.co = applications.COSidebarMenu

  console.info(helpers.Utils.log("Initialized"))
})

Hooks.once("i18nInit", function () {
  // Traduction du tableau des conditions
  const customeffects = CONFIG.statusEffects.map((element) => {
    return {
      ...element,
      name: game.i18n.localize(element.name),
      description: game.i18n.localize(element.description),
    }
  })

  customeffects.sort((a, b) => a.name.localeCompare(b.name))
  CONFIG.statusEffects = customeffects
})

Hooks.on("renderChatMessageHTML", applications.hooks.renderChatMessageHTML)
Hooks.on("createActor", applications.hooks.createActor)
Hooks.on("updateActor", applications.hooks.updateActor)
Hooks.on("hotbarDrop", applications.hooks.hotbarDrop)
Hooks.on("renderTokenHUD", applications.hooks.renderTokenHUD)
Hooks.on("co2.companionMasterDeleted", applications.hooks.companionMasterDeleted)

/**
 * Register world usage statistics
 * Asynchronous and never awaited : a slow or unreachable server does not block the interface
 * @param {string} registerKey
 */
async function registerWorldCount(registerKey) {
  if (!game.user.isGM) return
  try {
    let worldKey = game.settings.get(registerKey, "worldKey")
    if (!worldKey) {
      worldKey = foundry.utils.randomID(32)
      await game.settings.set(registerKey, "worldKey", worldKey)
    }

    // Simple API counter
    const worldData = {
      register_key: registerKey,
      world_key: worldKey,
      foundry_version: `${game.release.generation}.${game.release.build}`,
      system_name: game.system.id,
      system_version: game.system.version,
    }

    await fetch("https://worlds.qawstats.info/worlds-counter", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(worldData),
    })
  } catch (error) {
    console.warn(helpers.Utils.log("World count registration failed"), error)
  }
}

Hooks.once("ready", async function () {
  if (!CONFIG.debug.co2) {
    if (game.settings.get("co2", "debugMode")) {
      CONFIG.debug.co2 = {
        hooks: true,
        resolvers: true,
        rolls: true,
        sheets: true,
        actions: true,
        chat: true,
        combat: true,
      }
    } else
      CONFIG.debug.co2 = {
        hooks: false,
        resolvers: false,
        rolls: false,
        sheets: false,
        actions: false,
        chat: false,
        combat: false,
      }
  }

  // Migration : suppression de l'option "none" pour displayDifficulty
  if (game.user.isGM && game.settings.get("co2", "displayDifficulty") === "none") {
    await game.settings.set("co2", "displayDifficulty", "gm")
  }

  // Migration : les postures défensives sont passées du système à un module de contenu.
  // Si plus aucun module ne les déclare, on retire les effets restés sur les acteurs.
  if (game.user.isGM) await helpers.Utils.removeOrphanDefenseStances()

  // Automated Animations
  helpers.registerAutomatedAnimations()

  // Statistics
  registerWorldCount("co2")

  // Party Sheet
  game.system.partySheet = new applications.COPartySheet()
  if (game.user.isGM) {
    game.system.partySheet.render({ force: true })
  }

  // Notes de version : affichées au MJ après une mise à jour du système
  await applications.COReleaseNotes.displayIfNeeded()

  console.info(helpers.Utils.log(game.i18n.localize("CO.notif.ready")))
})
