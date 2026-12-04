/**
 * Chargement des variables d'environnement du bot.
 *
 * `npm run bot` charge déjà `.env` via `--env-file-if-exists`. Ce module
 * complète ensuite les variables absentes ou vides depuis `.env.local`, sans
 * jamais écraser une valeur déjà renseignée ni journaliser de secret.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const ICI = path.dirname(fileURLToPath(import.meta.url));

/** Racine du projet : `bot/src` → `bot` → racine. */
export const ENV_LOCAL = path.resolve(ICI, "..", "..", ".env.local");

/**
 * @param {string} contenu contenu d'un fichier au format dotenv
 * @param {Record<string, string|undefined>} [env]
 * @returns {string[]} noms des variables ajoutées, jamais leurs valeurs
 */
export function completerEnvironnement(contenu, env = process.env) {
  if (typeof contenu !== "string" || contenu === "") return [];

  let valeurs;
  try {
    valeurs = parseEnv(contenu);
  } catch {
    return [];
  }

  const ajouts = [];
  for (const [cle, valeur] of Object.entries(valeurs)) {
    if (typeof valeur !== "string" || valeur.trim() === "") continue;
    if (env[cle] === undefined || env[cle] === "") {
      env[cle] = valeur;
      ajouts.push(cle);
    }
  }
  return ajouts;
}

/**
 * @param {string} [chemin]
 * @param {Record<string, string|undefined>} [env]
 * @returns {string[]} noms des variables ajoutées
 */
export function chargerEnvLocal(chemin = ENV_LOCAL, env = process.env) {
  try {
    return completerEnvironnement(readFileSync(chemin, "utf8"), env);
  } catch {
    return [];
  }
}
