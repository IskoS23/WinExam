/**
 * Mise en forme des messages envoyés à l'élève sur Telegram.
 *
 * Le prompt impose déjà 8 lignes maximum ; la couche de transport vérifie
 * aussi cette limite et reste sous la limite Telegram de 4096 caractères.
 */

export const LIMITE_LIGNES = 8;
export const LIMITE_CARACTERES = 4000;

const REPLI = "Je n'ai pas pu préparer une réponse claire. Réessaie.";

/**
 * @param {unknown} texte texte produit par le modèle
 * @returns {string} texte sûr à envoyer sur Telegram
 */
export function formaterMessageTelegram(texte) {
  if (typeof texte !== "string") return REPLI;

  const lignes = texte.replace(/\r\n?/g, "\n").split("\n");
  const tronqueLignes = lignes.length > LIMITE_LIGNES;
  let sortie = (tronqueLignes ? lignes.slice(0, LIMITE_LIGNES) : lignes)
    .join("\n")
    .trimEnd();
  let tronque = tronqueLignes;

  if (sortie.length > LIMITE_CARACTERES) {
    sortie = sortie.slice(0, LIMITE_CARACTERES - 1).trimEnd();
    tronque = true;
  }

  if (!sortie) return REPLI;
  return tronque ? `${sortie}…` : sortie;
}
