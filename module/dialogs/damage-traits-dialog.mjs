import { SYSTEM } from "../config/system.mjs"

/**
 * Fenêtre modale de configuration des défenses aux dommages (RD par type, résistances,
 * immunités, vulnérabilités et contournements), inspirée de TraitConfig / DamageModificationConfig.
 */
export class CoDamageTraitsDialog extends foundry.applications.api.DialogV2 {
  /** @override */
  static DEFAULT_OPTIONS = {
    classes: ["co", "damage-traits-dialog"],
    position: {
      width: 540,
      height: "auto",
    },
  }

  /**
   * @param {object} options
   * @param {COActor} options.actor Acteur à modifier.
   * @param {"reductions"|"resistances"|"immunities"|"vulnerabilities"} options.mode Catégorie éditée.
   */
  constructor({ actor, mode }) {
    super({ mode })
    this.actor = actor
    this.mode = mode
    this.sources = actor.system.getDamageDefenseSources()
    this.draft = this._initDraft()
  }

  /** @override */
  get title() {
    return this.mode ? game.i18n.localize(`CO.damageTraits.${this.mode}.dialogTitle`) : ""
  }

  /**
   * Initialise une copie locale éditable depuis les données de l'acteur.
   * @returns {object}
   * @private
   */
  _initDraft() {
    if (this.mode === "reductions") {
      const dr = this.actor.system.combat?.dr
      const bypassesByGroup = {}
      const existingByGroup = dr?.bypassesByGroup ?? {}
      for (const groupId of Object.keys(SYSTEM.DAMAGE_GROUPS)) {
        bypassesByGroup[groupId] = new Set(existingByGroup[groupId] ?? [])
      }
      return {
        byType: foundry.utils.deepClone(dr?.byType ?? {}),
        bypasses: new Set(dr?.bypasses ?? []),
        bypassesByGroup,
        stackTyped: dr?.stackTyped ?? true,
        custom: dr?.custom ?? "",
      }
    }
    const trait = this.actor.system.damageTraits?.[this.mode]
    const values = new Set(trait?.values ?? [])
    const bypassesByGroup = {}
    const existingByGroup = trait?.bypassesByGroup ?? {}
    const hasStoredByGroup = Object.values(existingByGroup).some((arr) => Array.isArray(arr) && arr.length > 0)
    const legacyBypasses = [...(trait?.bypasses ?? [])]

    for (const [groupId, groupDef] of Object.entries(SYSTEM.DAMAGE_GROUPS)) {
      if (hasStoredByGroup) {
        bypassesByGroup[groupId] = new Set(existingByGroup[groupId] ?? [])
      } else if (legacyBypasses.length > 0 && (groupDef.types ?? []).some((t) => values.has(t))) {
        bypassesByGroup[groupId] = new Set(legacyBypasses)
      } else {
        bypassesByGroup[groupId] = new Set()
      }
    }
    bypassesByGroup.qualities = hasStoredByGroup
      ? new Set(existingByGroup.qualities ?? [])
      : legacyBypasses.length > 0 && Object.keys(SYSTEM.DAMAGE_QUALITIES).some((q) => values.has(q))
        ? new Set(legacyBypasses)
        : new Set()

    return {
      values,
      bypasses: new Set(legacyBypasses),
      bypassesByGroup,
      custom: trait?.custom ?? "",
    }
  }

  /** @override */
  _initializeApplicationOptions(options) {
    options.buttons = [
      {
        action: "save",
        label: game.i18n.localize("CO.ui.submit"),
        icon: "fas fa-check",
        default: true,
        callback: async () => this._save(),
      },
      {
        action: "cancel",
        label: game.i18n.localize("CO.ui.cancel"),
        icon: "fas fa-times",
      },
    ]
    options = super._initializeApplicationOptions(options)
    const mode = options.mode ?? this.mode
    options.window.title = mode ? game.i18n.localize(`CO.damageTraits.${mode}.dialogTitle`) : ""
    return options
  }

  /** @override */
  async _renderHTML(context, options) {
    const isReductions = this.mode === "reductions"
    const showGlobalBypasses = this.mode === "reductions"
    const showGroupBypasses = this.mode === "reductions" || this.mode === "resistances" || this.mode === "immunities"
    const showQualities = this.mode === "resistances" || this.mode === "immunities" || this.mode === "vulnerabilities"
    const showQualitiesBypasses = this.mode === "resistances" || this.mode === "immunities"

    const groups = Object.values(SYSTEM.DAMAGE_GROUPS).map((group) => {
      const types = group.types
        .filter((typeId) => SYSTEM.DAMAGE_TYPES[typeId])
        .map((typeId) => {
          const def = SYSTEM.DAMAGE_TYPES[typeId]
          if (isReductions) {
            const effList = this.sources.reductions[typeId] ?? []
            const effTotal = effList.reduce((sum, e) => sum + e.value, 0)
            const effTooltip = effList.map((e) => `${e.source} (+${e.value})`).join(", ")
            return {
              id: typeId,
              label: def.label,
              value: Number(this.draft.byType[typeId]) || 0,
              effTotal,
              effTooltip,
            }
          }
          const effSources = this.sources[this.mode]?.[typeId] ?? []
          const fromEffect = effSources.length > 0
          return {
            id: typeId,
            label: def.label,
            checked: this.draft.values.has(typeId) || fromEffect,
            fromEffect,
            effTooltip: fromEffect ? game.i18n.format("CO.damageTraits.fromEffect", { source: effSources.join(", ") }) : "",
          }
        })

      const checkedCount = types.filter((t) => !isReductions && this.draft.values.has(t.id)).length
      const groupBypasses = showGroupBypasses
        ? Object.values(SYSTEM.DAMAGE_BYPASSES).map((b) => ({
            id: b.id,
            label: b.label,
            checked: Boolean(this.draft.bypassesByGroup?.[group.id]?.has(b.id)),
          }))
        : []
      return {
        id: group.id,
        label: group.label,
        noMaster: Boolean(group.noMaster),
        allChecked: !group.noMaster && types.length > 0 && checkedCount === types.length,
        indeterminate: !group.noMaster && checkedCount > 0 && checkedCount < types.length,
        types,
        bypasses: groupBypasses,
      }
    })

    const qualities = showQualities
      ? Object.values(SYSTEM.DAMAGE_QUALITIES).map((q) => {
          const effSources = this.sources[this.mode]?.[q.id] ?? []
          const fromEffect = effSources.length > 0
          return {
            id: q.id,
            label: q.label,
            checked: this.draft.values.has(q.id) || fromEffect,
            fromEffect,
            effTooltip: fromEffect ? game.i18n.format("CO.damageTraits.fromEffect", { source: effSources.join(", ") }) : "",
          }
        })
      : []

    const qualitiesBypasses = showQualitiesBypasses
      ? Object.values(SYSTEM.DAMAGE_BYPASSES).map((b) => ({
          id: b.id,
          label: b.label,
          checked: Boolean(this.draft.bypassesByGroup?.qualities?.has(b.id)),
        }))
      : []

    const bypasses = showGlobalBypasses
      ? Object.values(SYSTEM.DAMAGE_BYPASSES).map((b) => ({
          id: b.id,
          label: b.label,
          checked: this.draft.bypasses.has(b.id),
        }))
      : []

    return foundry.applications.handlebars.renderTemplate("systems/co2/templates/dialogs/damage-traits-dialog.hbs", {
      mode: this.mode,
      isReductions,
      showGlobalBypasses,
      showGroupBypasses,
      showQualities,
      showQualitiesBypasses,
      globalDr: this.actor.system.combat?.dr?.value ?? 0,
      stackTyped: this.draft.stackTyped ?? true,
      groups,
      qualities,
      qualitiesBypasses,
      bypasses,
      custom: this.draft.custom,
    })
  }

  /** @override */
  _replaceHTML(result, content, options) {
    content.innerHTML = result

    // État indéterminé sur les cases maîtres des groupes
    content.querySelectorAll("input.group-master-cb").forEach((master) => {
      master.indeterminate = master.dataset.indeterminate === "true"
      master.addEventListener("change", () => {
        const groupId = master.dataset.group
        const groupTypes = SYSTEM.DAMAGE_GROUPS[groupId]?.types ?? []
        for (const typeId of groupTypes) {
          if (master.checked) this.draft.values.add(typeId)
          else this.draft.values.delete(typeId)
        }
        content.querySelectorAll(`input.trait-type-cb[data-group="${groupId}"]`).forEach((cb) => {
          if (!cb.disabled) cb.checked = master.checked
        })
        master.indeterminate = false
      })
    })

    content.querySelectorAll("input.trait-type-cb").forEach((cb) => {
      cb.addEventListener("change", () => {
        if (cb.checked) this.draft.values.add(cb.value)
        else this.draft.values.delete(cb.value)
        const groupId = cb.dataset.group
        if (groupId && SYSTEM.DAMAGE_GROUPS[groupId] && !SYSTEM.DAMAGE_GROUPS[groupId].noMaster) {
          this._syncGroupMaster(content, groupId)
        }
      })
    })

    content.querySelectorAll("input.dm-type-input").forEach((inp) => {
      inp.addEventListener("input", () => {
        const val = Math.max(0, parseInt(inp.value, 10) || 0)
        if (val > 0) this.draft.byType[inp.dataset.type] = val
        else delete this.draft.byType[inp.dataset.type]
      })
    })

    content.querySelectorAll("input.bypass-cb").forEach((cb) => {
      cb.addEventListener("change", () => {
        const groupId = cb.dataset.group
        const targetSet = groupId ? this.draft.bypassesByGroup?.[groupId] : this.draft.bypasses
        if (!targetSet) return
        if (cb.checked) targetSet.add(cb.value)
        else targetSet.delete(cb.value)
      })
    })

    const stackTypedCb = content.querySelector("input.dr-stack-typed-cb")
    if (stackTypedCb) {
      stackTypedCb.addEventListener("change", () => {
        this.draft.stackTyped = stackTypedCb.checked
      })
    }

    const customInput = content.querySelector("input.trait-custom-input")
    if (customInput) {
      customInput.addEventListener("input", () => {
        this.draft.custom = customInput.value
      })
    }

    const saveBtn = content.querySelector("button.damage-traits-save-btn")
    if (saveBtn) {
      saveBtn.addEventListener("click", async () => {
        await this._save()
        this.close()
      })
    }

    const cancelBtn = content.querySelector("button.damage-traits-cancel-btn")
    if (cancelBtn) {
      cancelBtn.addEventListener("click", () => {
        this.close()
      })
    }
  }

  /**
   * Met à jour l'état coché / indéterminé d'une case parente après clic sur un type enfant.
   * @param {HTMLElement} content Conteneur DOM de la modale.
   * @param {string} groupId Identifiant du groupe.
   * @private
   */
  _syncGroupMaster(content, groupId) {
    const master = content.querySelector(`input.group-master-cb[data-group="${groupId}"]`)
    if (!master) return
    const groupTypes = SYSTEM.DAMAGE_GROUPS[groupId]?.types ?? []
    const checkedCount = groupTypes.filter((t) => this.draft.values.has(t)).length
    master.checked = checkedCount === groupTypes.length && groupTypes.length > 0
    master.indeterminate = checkedCount > 0 && checkedCount < groupTypes.length
  }

  /**
   * Persiste les modifications sur le document acteur.
   * @returns {Promise<COActor>}
   * @private
   */
  async _save() {
    if (this.mode === "reductions") {
      const cleanByGroup = {}
      for (const groupId of Object.keys(SYSTEM.DAMAGE_GROUPS)) {
        cleanByGroup[groupId] = [...(this.draft.bypassesByGroup?.[groupId] ?? [])]
      }
      const updates = {
        "system.combat.dr.bypasses": [...this.draft.bypasses],
        "system.combat.dr.bypassesByGroup": cleanByGroup,
        "system.combat.dr.stackTyped": Boolean(this.draft.stackTyped),
        "system.combat.dr.custom": this.draft.custom.trim(),
      }
      const existingByType = this.actor.system.combat?.dr?.byType ?? {}
      for (const existingKey of Object.keys(existingByType)) {
        if (!(existingKey in this.draft.byType)) {
          updates[`system.combat.dr.byType.${existingKey}`] = new foundry.data.operators.ForcedDeletion()
        }
      }
      for (const [typeId, val] of Object.entries(this.draft.byType)) {
        const num = Math.max(0, parseInt(val, 10) || 0)
        if (num > 0) updates[`system.combat.dr.byType.${typeId}`] = num
        else if (typeId in existingByType) updates[`system.combat.dr.byType.${typeId}`] = new foundry.data.operators.ForcedDeletion()
      }
      return this.actor.update(updates)
    }

    const basePath = `system.damageTraits.${this.mode}`
    const updates = {
      [`${basePath}.values`]: [...this.draft.values],
      [`${basePath}.custom`]: this.draft.custom.trim(),
    }
    if (this.mode === "resistances" || this.mode === "immunities") {
      const cleanByGroup = {}
      for (const groupId of [...Object.keys(SYSTEM.DAMAGE_GROUPS), "qualities"]) {
        cleanByGroup[groupId] = [...(this.draft.bypassesByGroup?.[groupId] ?? [])]
      }
      updates[`${basePath}.bypassesByGroup`] = cleanByGroup
      updates[`${basePath}.bypasses`] = []
    }
    return this.actor.update(updates)
  }
}
