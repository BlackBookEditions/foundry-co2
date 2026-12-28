import { AbilityValue } from "./ability-value.mjs"
import { BaseValue } from "./base-value.mjs"

export class CompanionAbilityValue extends AbilityValue {
  static defineSchema() {
    const schema = super.defineSchema()
    schema.formula = new foundry.data.fields.StringField({ required: true, nullable: false, initial: "" })
    return schema
  }
}

export class CompanionCombatValue extends BaseValue {
  static defineSchema() {
    const schema = super.defineSchema()
    schema.formula = new foundry.data.fields.StringField({ required: true, nullable: false, initial: "" })
    return schema
  }
}

/**
 * Valeur de réduction des dommages (RD) pour Rencontre / Compagnon.
 */
export class CompanionDamageReductionValue extends CompanionCombatValue {
  static defineSchema() {
    const fields = foundry.data.fields
    const schema = super.defineSchema()
    schema.byType = new fields.ObjectField({ required: true, initial: {} })
    schema.bypasses = new fields.SetField(new fields.StringField({ required: false, blank: true }))
    schema.bypassesByGroup = new fields.ObjectField({ initial: () => ({}) })
    schema.stackTyped = new fields.BooleanField({ initial: true })
    schema.custom = new fields.StringField({ required: false, blank: true, initial: "" })
    return schema
  }
}
