/**
 * Gestion d'un message Telegram, sans réseau.
 *
 * `index.mjs` fournit l'envoi réel ; les tests injectent des fonctions
 * factices. La mémoire de conversation ne conserve que les messages échangés
 * (jamais le JSON du modèle ni les résultats d'outils) et le texte de l'élève
 * n'est jamais journalisé.
 */

import { supprimerImage as supprimerImageDefaut } from "./graph.js";
import { creerMemoire } from "./memoire.js";
import { estCommandeStart, TEXTE_BIENVENUE } from "./messages.js";
import { messagePourErreur, repondreAEleve } from "./reponse.js";

export const DELAI_ENTRE_QUESTIONS_MS = 2000;

/**
 * @param {object} params
 * @param {Function} params.appelerModele fournisseur LLM injecté
 * @param {(chatId: number, texte: string) => Promise<void>} params.envoyer
 * @param {(chatId: number, chemin: string) => Promise<void>} [params.envoyerPhoto]
 * @param {(reponse: {fichier?: string}) => Promise<boolean>} [params.supprimerImage]
 * @param {object} [params.outils] `verifier` / `graphique` injectables (tests)
 * @param {object} [params.memoire] mémoire injectable (tests)
 * @param {{log?: Function, error?: Function}} [params.journal]
 * @param {() => number} [params.maintenant]
 * @returns {(message: object) => Promise<void>}
 */
export function creerGestionnaire({
  appelerModele,
  envoyer,
  envoyerPhoto,
  supprimerImage = supprimerImageDefaut,
  outils = {},
  memoire = creerMemoire(),
  journal = console,
  maintenant = Date.now,
} = {}) {
  if (typeof appelerModele !== "function") {
    throw new Error("appelerModele requis");
  }
  if (typeof envoyer !== "function") throw new Error("envoyer requis");

  const derniereQuestion = new Map();

  return async function gerer(message) {
    const texte = message?.text?.trim() ?? "";
    const chatId = message?.chat?.id;

    if (!chatId) return;

    if (estCommandeStart(texte)) {
      memoire.reinitialiser(chatId);
      await envoyer(chatId, TEXTE_BIENVENUE);
      return;
    }

    if (!texte) {
      await envoyer(chatId, messagePourErreur({ erreur: "entree" }));
      return;
    }

    if (texte.startsWith("/")) return;

    const instant = maintenant();
    if (
      instant - (derniereQuestion.get(chatId) ?? 0) <
      DELAI_ENTRE_QUESTIONS_MS
    ) {
      await envoyer(chatId, "Attends un petit peu avant une nouvelle question.");
      return;
    }
    derniereQuestion.set(chatId, instant);

    try {
      const resultat = await repondreAEleve({
        appelerModele,
        messageEleve: texte,
        historique: memoire.lire(chatId),
        outils,
      });
      journal.log(`LLM : ${resultat.ok ? "ok" : resultat.erreur ?? "inconnu"}`);

      await envoyer(chatId, resultat.texte);

      if (resultat.ok) {
        memoire.ajouter(chatId, "user", texte);
        memoire.ajouter(chatId, "assistant", resultat.texte);
      }

      if (resultat.photo) {
        try {
          if (envoyerPhoto) {
            await envoyerPhoto(chatId, resultat.photo);
          } else {
            journal.error("Envoi d'image non configuré.");
          }
        } catch {
          journal.error("Envoi de l'image impossible.");
        } finally {
          try {
            await supprimerImage({ fichier: resultat.photo });
          } catch {
            journal.error("Suppression de l'image impossible.");
          }
        }
      }
    } catch {
      journal.error("Réponse impossible.");
      await envoyer(
        chatId,
        messagePourErreur({ erreur: "modele_indisponible" }),
      );
    }
  };
}
