export class BaseValue extends foundry.abstract.DataModel {
  static defineSchema() {
    const fields = foundry.data.fields
    return {
      base: new fields.NumberField({ required: true, nullable: false, initial: 0, integer: true }),
      ability: new fields.StringField({ required: false, nullable: true, initial: null }),
      details: new fields.StringField({ required: false, nullable: true, initial: null }),
      unit: new fields.StringField({ required: false, nullable: true, initial: null }),
      min: new fields.NumberField({ required: false, nullable: true, initial: null, integer: true }),
      max: new fields.NumberField({ required: false, nullable: true, initial: null, integer: true }),
      bonuses: new fields.SchemaField({
        sheet: new fields.NumberField({ required: true, initial: 0, integer: true }),
        effects: new fields.NumberField({ required: true, initial: 0, integer: true }),
      }),
      value: new fields.NumberField({ integer: true }),
    }
  }
}

/**
 * Valeur de réduction des dommages (RD) étendue : conserve la RD globale (`base`, `bonuses`, `value`)
 * et ajoute les RD par type, les contournements (« sauf ») et la note personnalisée.
 */
export class DamageReductionValue extends BaseValue {
  static defineSchema() {
    const fields = foundry.data.fields
    return {
      ...super.defineSchema(),
      byType: new fields.ObjectField({ required: true, initial: {} }),
      bypasses: new fields.SetField(new fields.StringField({ required: false, blank: true })),
      bypassesByGroup: new fields.ObjectField({ initial: () => ({}) }),
      stackTyped: new fields.BooleanField({ initial: true }),
      custom: new fields.StringField({ required: false, blank: true, initial: "" }),
    }
  }
}
