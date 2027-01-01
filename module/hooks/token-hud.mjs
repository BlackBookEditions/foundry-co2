import COManeuverWindow from "../applications/maneuver-window.mjs"

/**
 * Ajoute le bouton des manœuvres de combat au HUD d'un token, si un module de contenu en déclare.
 *
 * @param {TokenHUD} hud
 * @param {HTMLElement} html
 */
export function renderTokenHUD(hud, html) {
  const actor = hud.object?.actor
  if (!actor?.isOwner || !COManeuverWindow.isAvailable || html.querySelector(".co-maneuver-control")) return

  const label = game.i18n.localize("CO.maneuver.open")
  const button = document.createElement("button")
  button.type = "button"
  button.classList.add("control-icon", "co-maneuver-control")
  button.dataset.tooltip = label
  button.ariaLabel = label
  const icon = document.createElement("i")
  icon.className = COManeuverWindow.ICON
  icon.inert = true
  button.append(icon)
  button.addEventListener("click", () => {
    COManeuverWindow.open(actor)
    hud.close()
  })
  html.querySelector(".col.left")?.append(button)
}
