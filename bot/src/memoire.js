/**
 * Mémoire de conversation par élève, en RAM uniquement.
 *
 * Seuls les messages réellement échangés sont conservés : jamais le JSON brut
 * du modèle, les arguments d'outils ni les résultats SymPy. Les identifiants
 * Telegram servent de clés en mémoire mais ne sont jamais journalisés.
 *
 * La mémoire est bornée en nombre de messages, en taille de message et en
 * nombre de conversations pour éviter une croissance sans limite.
 */

export const MAX_MESSAGES = 12;
export const MAX_CARACTERES = 1200;
export const MAX_CONVERSATIONS = 500;

const ROLES = new Set(["user", "assistant"]);

/**
 * @param {object} [options]
 * @param {number} [options.maxMessages] messages gardés par conversation
 * @param {number} [options.maxCaracteres] taille maximale d'un message
 * @param {number} [options.maxConversations] conversations gardées en RAM
 */
export function creerMemoire({
  maxMessages = MAX_MESSAGES,
  maxCaracteres = MAX_CARACTERES,
  maxConversations = MAX_CONVERSATIONS,
} = {}) {
  const conversations = new Map();

  function borner(contenu) {
    const texte = String(contenu ?? "")
      .replace(/\r\n?/g, "\n")
      .trim();
    if (!texte) return "";
    if (texte.length <= maxCaracteres) return texte;
    return `${texte.slice(0, maxCaracteres - 1).trimEnd()}…`;
  }

  /**
   * @param {number|string} chatId
   * @returns {Array<{role: "user"|"assistant", content: string}>} copie
   */
  function lire(chatId) {
    const messages = conversations.get(chatId);
    return messages ? messages.map((message) => ({ ...message })) : [];
  }

  /**
   * @param {number|string} chatId
   * @param {"user"|"assistant"} role
   * @param {unknown} contenu
   * @returns {boolean} vrai si le message a été conservé
   */
  function ajouter(chatId, role, contenu) {
    if (chatId === undefined || chatId === null) return false;
    if (!ROLES.has(role)) return false;

    const texte = borner(contenu);
    if (!texte) return false;

    let messages = conversations.get(chatId);
    if (!messages) {
      messages = [];
      conversations.set(chatId, messages);

      while (conversations.size > maxConversations) {
        const plusAncien = conversations.keys().next().value;
        conversations.delete(plusAncien);
      }
    }

    messages.push({ role, content: texte });
    while (messages.length > maxMessages) messages.shift();
    return true;
  }

  /**
   * @param {number|string} chatId
   * @returns {boolean} vrai si une conversation a été effacée
   */
  function reinitialiser(chatId) {
    return conversations.delete(chatId);
  }

  /**
   * @param {number|string} chatId
   * @returns {number}
   */
  function taille(chatId) {
    return conversations.get(chatId)?.length ?? 0;
  }

  return { lire, ajouter, reinitialiser, taille };
}
