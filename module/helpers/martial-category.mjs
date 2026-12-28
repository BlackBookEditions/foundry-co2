/**
 * Construit les choix de la liste « Catégorie martiale » d'un équipement.
 *
 * Les catégories sont déclarées par les modules de contenu. Si celui qui porte la catégorie enregistrée est désactivé,
 * elle est ajoutée à la liste : sans cela, la fiche l'effacerait ou la remplacerait à la première modification.
 *
 * @param {Array<{key: string, label: string}>} trainings Catégories du type d'équipement (armes, armures ou boucliers).
 * @param {string} current Catégorie enregistrée sur l'objet.
 * @param {Array<{key: string}>} known Catégories connues, tous types confondus : une catégorie connue d'un autre type
 *                                     (équipement qui vient de changer de type) n'est pas conservée.
 * @param {string} unknownLabel Libellé de la catégorie inconnue.
 * @returns {Record<string, string>} Libellés indexés par clé.
 */
export function buildMartialCategoryChoices(trainings, current, known, unknownLabel) {
  const choices = Object.fromEntries(trainings.map(({ key, label }) => [key, label]))
  if (current && !known.some(({ key }) => key === current)) choices[current] = unknownLabel
  return choices
}
