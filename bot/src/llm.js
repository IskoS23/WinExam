/**
 * Couche IA : prompt système, appel au modèle, validation du JSON.
 *
 * Le fournisseur de modèle n'est pas figé (décision ouverte). L'appelant
 * injecte `appelerModele`, ce qui permet de brancher n'importe quelle API sans
 * dépendance ici :
 *
 *   const resultat = await obtenirReponse({
 *     appelerModele: async (messages) => ({ texte, usage }),
 *     messageEleve: "Factorise x^2-1",
 *     historique,
 *   });
 *
 * Ne lève jamais : une panne ou une sortie invalide devient `{ ok: false }`.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { analyserReponse } from "./contrat.js";

const ICI = path.dirname(fileURLToPath(import.meta.url));

/** Prompt système par défaut. */
export const PROMPT_SYSTEME = path.resolve(ICI, "..", "prompt", "system.fr.md");

/**
 * @typedef {{role: "system"|"user"|"assistant", content: string}} Message
 * @typedef {(messages: Message[], options?: object) =>
 *   Promise<string | {texte: string, usage?: object}>} AppelerModele
 */

export async function chargerPrompt(chemin = PROMPT_SYSTEME) {
  return readFile(chemin, "utf8");
}

/**
 * Prépare les messages : prompt système, historique, puis message de l'élève.
 *
 * @param {object} params
 * @param {string} params.prompt
 * @param {Message[]} [params.historique] messages précédents (sans le système)
 * @param {string} params.messageEleve
 * @returns {Message[]}
 */
export function construireMessages({ prompt, historique = [], messageEleve }) {
  const passe = Array.isArray(historique) ? historique : [];
  return [
    { role: "system", content: prompt },
    ...passe,
    { role: "user", content: messageEleve },
  ];
}

/**
 * Joue un tour de tutorat et renvoie la réponse validée.
 *
 * @param {object} params
 * @param {AppelerModele} params.appelerModele
 * @param {string} [params.prompt] prompt système ; chargé du fichier si absent
 * @param {Message[]} [params.historique]
 * @param {string} params.messageEleve
 * @param {object} [params.options] transmis tel quel à `appelerModele`
 * @returns {Promise<
 *   | {ok: true, reponse: object, avertissements: string[], lignes: number,
 *      usage: object|null, texte: string}
 *   | {ok: false, erreur: string, detail?: string, erreurs?: string[],
 *      texte?: string}
 * >}
 */
export async function obtenirReponse({
  appelerModele,
  prompt,
  historique,
  messageEleve,
  options,
} = {}) {
  if (typeof appelerModele !== "function") {
    return { ok: false, erreur: "configuration", detail: "appelerModele requis" };
  }
  if (typeof messageEleve !== "string" || messageEleve.trim() === "") {
    return { ok: false, erreur: "entree", detail: "messageEleve vide" };
  }

  let systeme = prompt;
  if (systeme === undefined) {
    try {
      systeme = await chargerPrompt();
    } catch {
      return { ok: false, erreur: "prompt_indisponible" };
    }
  }

  const messages = construireMessages({
    prompt: systeme,
    historique,
    messageEleve,
  });

  let brut;
  try {
    brut = await appelerModele(messages, options);
  } catch (erreur) {
    return {
      ok: false,
      erreur: "modele_indisponible",
      detail: erreur instanceof Error ? erreur.message : String(erreur),
    };
  }

  const texte = typeof brut === "string" ? brut : brut?.texte;
  if (typeof texte !== "string") {
    return {
      ok: false,
      erreur: "modele_indisponible",
      detail: "réponse du modèle sans texte",
    };
  }

  const analyse = analyserReponse(texte);
  if (!analyse.ok) {
    return {
      ok: false,
      erreur: "reponse_invalide",
      erreurs: analyse.erreurs,
      texte,
    };
  }

  const usage =
    brut !== null && typeof brut === "object" ? (brut.usage ?? null) : null;

  return { ...analyse, usage, texte };
}
