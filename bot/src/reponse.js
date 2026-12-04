/**
 * Tour de tutorat côté bot, sans transport Telegram.
 *
 * Le modèle répond uniquement par le JSON du contrat ; seul son champ
 * `message` est envoyé à l'élève. Les outils Python (`verifier`, `graphique`)
 * sont appelés via `tuteur.js`. Si une vérification demandée n'est ni
 * `calcule` ni `confirme`, le message du modèle est remplacé : aucun résultat
 * non vérifié n'est présenté comme certain.
 *
 * Aucun détail technique ni secret n'est renvoyé à l'élève.
 */

import { estLimiteAtteinte } from "./fournisseur.js";
import { formaterMessageTelegram } from "./message.js";
import { jouerTour } from "./tuteur.js";

const MESSAGE_NON_VERIFIE =
  "Résultat non vérifié.\n" +
  "Je préfère ne pas te le présenter comme certain.\n" +
  "Revérifie l'étape avec ton professeur.";

const MESSAGES = Object.freeze({
  limite: "Le modèle reçoit trop de demandes. Réessaie dans un instant.",
  configuration: "Le tuteur n'est pas encore configuré. Réessaie plus tard.",
  entree: "Écris ta question en texte et je t'aide à chercher.",
  prompt: "Mon guide pédagogique est momentanément indisponible. Réessaie plus tard.",
  modele: "Je n'arrive pas à joindre le modèle pour l'instant. Réessaie plus tard.",
  invalide: "Je n'ai pas réussi à préparer une réponse claire. Reformule ta question.",
  inconnu: "Je n'ai pas pu répondre pour l'instant. Réessaie plus tard.",
});

/**
 * @param {{erreur?: string, detail?: unknown}} tour réponse invalide de `obtenirReponse`
 * @returns {string} message admissible pour l'élève
 */
export function messagePourErreur(tour) {
  if (estLimiteAtteinte(tour)) return MESSAGES.limite;

  switch (tour?.erreur) {
    case "configuration":
      return MESSAGES.configuration;
    case "entree":
      return MESSAGES.entree;
    case "prompt_indisponible":
      return MESSAGES.prompt;
    case "modele_indisponible":
      return MESSAGES.modele;
    case "reponse_invalide":
      return MESSAGES.invalide;
    default:
      return MESSAGES.inconnu;
  }
}

/**
 * @param {object} params
 * @param {Function} params.appelerModele fournisseur injecté
 * @param {string} params.messageEleve question de l'élève
 * @param {string} [params.prompt]
 * @param {Array<{role: string, content: string}>} [params.historique]
 * @param {object} [params.outils] `verifier` / `graphique` injectables (tests)
 * @returns {Promise<{
 *   ok: boolean,
 *   texte: string,
 *   erreur?: string,
 *   tour?: object,
 *   photo?: string|null,
 *   certain?: boolean
 * }>}
 */
export async function repondreAEleve({
  appelerModele,
  messageEleve,
  prompt,
  historique,
  outils = {},
} = {}) {
  const tour = await jouerTour({
    appelerModele,
    prompt,
    historique,
    messageEleve,
    outils,
  });

  if (!tour.ok) {
    return { ok: false, erreur: tour.erreur, texte: messagePourErreur(tour), tour };
  }

  // `jouerTour` applique déjà le contrat : confiance basse ou vérification
  // non confirmée interdit de présenter le message comme certain.
  const certain = tour.certain === true;

  const texte = formaterMessageTelegram(
    certain ? tour.reponse.message : MESSAGE_NON_VERIFIE,
  );

  const photo =
    tour.trace?.statut === "ok" && typeof tour.trace.fichier === "string"
      ? tour.trace.fichier
      : null;

  return { ok: true, texte, tour, photo, certain };
}
