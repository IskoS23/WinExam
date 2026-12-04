/**
 * Orchestration d'un tour de tutorat : modèle → JSON validé → outils.
 *
 * `obtenirReponse` (llm.js) produit la réponse structurée. Si elle contient
 * `verifier` ou `graphique`, les outils correspondants sont appelés et leur
 * verdict est remonté. Ce module ne connaît ni Telegram ni la base : il ne
 * lève jamais et laisse le transport décider quoi envoyer.
 *
 * Après envoi d'un PNG `trace`, l'appelant doit appeler
 * `supprimerImage(trace)` (graph.js).
 */

import { graphique as graphiqueDefaut } from "./graph.js";
import { obtenirReponse } from "./llm.js";
import { verifier as verifierDefaut } from "./verify.js";

const STATUTS_CERTAINS = new Set(["calcule", "confirme"]);

function outilEnErreur() {
  return { statut: "indetermine", detail: "outil en erreur" };
}

async function appelerSansLeVer(fn, entree, options) {
  try {
    return await fn(entree, options);
  } catch {
    return outilEnErreur();
  }
}

/**
 * Le contrat autorise à présenter un résultat comme certain seulement si la
 * confiance n'est pas basse et, quand une vérification a été demandée, si elle
 * vaut `calcule` ou `confirme`.
 *
 * @param {{reponse?: object, verification?: object|null}} params
 * @returns {boolean}
 */
export function peutAfficherCommeCertain({ reponse, verification }) {
  if (!reponse || reponse.confiance === "basse") return false;
  if (!reponse.verifier) return true;
  return Boolean(verification && STATUTS_CERTAINS.has(verification.statut));
}

/**
 * @param {object} params
 * @param {Function} params.appelerModele fournisseur injecté (voir llm.js)
 * @param {string} [params.prompt]
 * @param {Array<{role: string, content: string}>} [params.historique]
 * @param {string} params.messageEleve
 * @param {object} [params.options] `modele`, `verifier`, `graphique`
 * @param {object} [params.outils] `verifier` et `graphique` injectables (tests)
 * @returns {Promise<object>} résultat de `obtenirReponse`, enrichi de
 *   `verification`, `trace` et `certain`
 */
export async function jouerTour({
  appelerModele,
  prompt,
  historique,
  messageEleve,
  options = {},
  outils = {},
} = {}) {
  const tour = await obtenirReponse({
    appelerModele,
    prompt,
    historique,
    messageEleve,
    options: options.modele,
  });
  if (!tour.ok) return tour;

  const verifierFn = outils.verifier ?? verifierDefaut;
  const graphiqueFn = outils.graphique ?? graphiqueDefaut;

  const verification = tour.reponse.verifier
    ? await appelerSansLeVer(verifierFn, tour.reponse.verifier, options.verifier)
    : null;
  const trace = tour.reponse.graphique
    ? await appelerSansLeVer(
        graphiqueFn,
        tour.reponse.graphique,
        options.graphique,
      )
    : null;

  return {
    ...tour,
    verification,
    trace,
    certain: peutAfficherCommeCertain({ reponse: tour.reponse, verification }),
  };
}
