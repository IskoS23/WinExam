/**
 * Courbes et tableaux de variations via `tools/graphique.py`.
 *
 * Contrat : `tools/contrat-graphique.md`. Le PNG est produit par du code, jamais
 * par une image IA ; il est envoyé à l'élève puis supprimé.
 *
 * Sécurité : le chemin de sortie est toujours imposé par le bot. Un champ
 * `sortie` fourni par le modèle est ignoré, sinon le modèle pourrait écrire
 * n'importe où sur le disque.
 */

import { randomBytes } from "node:crypto";
import { readFile, unlink } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { appelerPython } from "./python.js";

const SIGNATURE_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

async function effacer(chemin) {
  try {
    await unlink(chemin);
  } catch {
    // Déjà absent : rien à signaler.
  }
}

/**
 * Trace une image et renvoie le verdict de l'outil.
 *
 * En cas de succès, `fichier` pointe un PNG temporaire : l'appelant l'envoie
 * puis appelle `supprimerImage(reponse)`.
 *
 * @param {unknown} entree champs du contrat `graphique`
 * @param {object} [options] voir `appelerPython`, plus `sortie` (tests)
 * @returns {Promise<{statut: string, fichier?: string, [cle: string]: unknown}>}
 */
export async function graphique(entree, options = {}) {
  if (entree === null || typeof entree !== "object" || Array.isArray(entree)) {
    return { statut: "indetermine", detail: "entrée invalide" };
  }

  const { sortie: _ignoree, ...reste } = entree;
  const chemin =
    options.sortie ??
    path.join(os.tmpdir(), `winexam-${randomBytes(6).toString("hex")}.png`);

  const reponse = await appelerPython(
    "graphique.py",
    { ...reste, sortie: chemin },
    options,
  );

  if (reponse.statut !== "ok") {
    await effacer(chemin);
    return reponse;
  }

  if (reponse.fichier !== chemin) {
    await effacer(chemin);
    return { statut: "indetermine", detail: "fichier inattendu" };
  }

  try {
    const debut = (await readFile(chemin)).subarray(0, 8);
    if (!debut.equals(SIGNATURE_PNG)) throw new Error("signature");
  } catch {
    await effacer(chemin);
    return { statut: "indetermine", detail: "image illisible" };
  }

  return reponse;
}

/**
 * Supprime le PNG d'une réponse `graphique` après envoi.
 *
 * @param {{fichier?: unknown}} [reponse]
 * @returns {Promise<boolean>} vrai si le fichier a été supprimé
 */
export async function supprimerImage(reponse) {
  if (!reponse || typeof reponse.fichier !== "string" || !reponse.fichier) {
    return false;
  }
  const existait = await readFile(reponse.fichier).then(
    () => true,
    () => false,
  );
  if (!existait) return false;
  await effacer(reponse.fichier);
  return true;
}
