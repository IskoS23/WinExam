/**
 * Texte de la première connexion Telegram.
 *
 * Ce module ne fait aucun appel réseau : il porte le message de bienvenue et
 * la reconnaissance de `/start`. Le reste des réponses passe par `reponse.js`.
 */

export const TEXTE_BIENVENUE =
  "Bienvenue sur WinExam ! 📚\n" +
  "Ton assistant de révision en mathématiques Terminale D.\n" +
  "Nous allons progresser ensemble.";

/**
 * Reconnaît `/start`, `/start@NomDuBot` et les espaces autour.
 * @param {string | null | undefined} texte
 * @returns {boolean}
 */
export function estCommandeStart(texte) {
  return /^\/start(?:@\w+)?(?:\s|$)/i.test((texte ?? "").trim());
}
