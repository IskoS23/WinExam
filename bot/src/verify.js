/**
 * Vérification d'un calcul par `tools/verifier.py`.
 *
 * Contrat : `tools/contrat-verifier.md`. La forme des expressions est stricte
 * (décision figée) : `*` explicite, `^` ou `**`, jamais `2x`.
 *
 * @example
 *   await verifier({ type: "derivee", expression: "x^3", resultat_attendu: "3*x^2" })
 *   // { statut: "confirme", resultat: "3*x**2" }
 */

import { appelerPython } from "./python.js";

/**
 * @param {unknown} entree champs du contrat `verifier`
 * @param {object} [options] voir `appelerPython`
 * @returns {Promise<{statut: string, [cle: string]: unknown}>}
 */
export function verifier(entree, options) {
  return appelerPython("verifier.py", entree, options);
}
