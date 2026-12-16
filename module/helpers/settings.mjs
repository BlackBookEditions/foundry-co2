/**
 * Enregistre les paramètres du système
 */
export function registerSystemSettings() {
  /**
   * Mode DEBUG
   */
  game.settings.register("co2", "debugMode", {
    name: "CO.settings.debugMode.name",
    hint: "CO.settings.debugMode.hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    requiresReload: true,
  })

  game.settings.register("co2", "usevarInit", {
    name: "CO.settings.varInit.name",
    hint: "CO.settings.varInit.hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    requiresReload: true,
  })

  game.settings.register("co2", "displayDifficulty", {
    name: "CO.settings.displayDifficulty.name",
    hint: "CO.settings.displayDifficulty.hint",
    scope: "world",
    config: true,
    default: "gm",
    type: String,
    choices: {
      all: "CO.settings.displayDifficulty.all",
      gm: "CO.settings.displayDifficulty.gm",
    },
  })

  game.settings.register("co2", "useComboRolls", {
    name: "CO.settings.useComboRolls.name",
    hint: "CO.settings.useComboRolls.hint",
    scope: "world",
    config: true,
    default: true,
    type: Boolean,
  })

  game.settings.register("co2", "allowPlayersToHealTargets", {
    name: "CO.settings.allowPlayersToHealTargets.name",
    hint: "CO.settings.allowPlayersToHealTargets.hint",
    scope: "world",
    config: true,
    default: true,
    type: Boolean,
  })

  game.settings.register("co2", "allowPlayersToModifyTargets", {
    name: "CO.settings.allowPlayersToModifyTargets.name",
    hint: "CO.settings.allowPlayersToModifyTargets.hint",
    scope: "world",
    config: true,
    default: false,
    type: Boolean,
  })

  game.settings.register("co2", "checkFreeHandsBeforeEquip", {
    name: "CO.settings.checkFreeHandsBeforeEquip.name",
    hint: "CO.settings.checkFreeHandsBeforeEquip.hint",
    scope: "world",
    config: true,
    default: "none",
    type: String,
    choices: {
      none: "CO.settings.checkFreeHandsBeforeEquip.none",
      all: "CO.settings.checkFreeHandsBeforeEquip.all",
      gm: "CO.settings.checkFreeHandsBeforeEquip.gm",
    },
  })

  /**
   * Intégration d'Automated Animations : le système lui transmet ses actions (touché et raté par cible, actions sans
   * jet) et arrête ses animations persistantes à la fin des effets. Sans effet si le module n'est pas actif.
   */
  game.settings.register("co2", "automatedAnimations", {
    name: "CO.settings.automatedAnimations.name",
    hint: "CO.settings.automatedAnimations.hint",
    scope: "world",
    config: true,
    default: true,
    type: Boolean,
    requiresReload: true,
  })

  /**
   * Dernière version dont l'utilisateur a marqué les notes comme lues, via la case à cocher de la
   * fenêtre des notes de version. Portée utilisateur : chaque MJ décide pour lui-même.
   */
  game.settings.register("co2", "lastReleaseNotesSeen", {
    scope: "user",
    config: false,
    type: String,
    default: "",
  })

  /**
   * World key used for statistics
   */
  game.settings.register("co2", "worldKey", {
    name: "Unique world key",
    scope: "world",
    config: false,
    type: String,
    default: "",
  })
}
