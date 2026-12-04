/**
 * Évaluation réelle du tuteur sur les 10 questions Terminale D.
 *
 * Lancement depuis la racine :
 *   node --env-file-if-exists=.env bot/evaluation/evaluer-terminale-d.mjs
 *
 * Chaque question est un premier tour indépendant (sans historique). Le script
 * appelle le vrai fournisseur LLM et les vrais outils Python, puis affiche un
 * bilan. Il ne fait pas partie de `npm test` : il coûte des appels réseau.
 *
 * Aucun identifiant élève n'est utilisé. Les secrets ne sont jamais affichés.
 */

import { creerAppelModele } from "../src/fournisseur.js";
import { fermerTravailleur } from "../src/python.js";
import { repondreAEleve } from "../src/reponse.js";
import { QUESTIONS } from "./questions-terminale-d.mjs";

const appelerModele = creerAppelModele();
const PAUSE_MS = Math.max(0, Number(process.env.EVAL_PAUSE_MS ?? 8000));

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let reussies = 0;
let certaines = 0;
let avecVerification = 0;
let horsLimite = 0;
const statuts = new Map();
const echecs = [];
const lignesExcessives = [];

for (const [index, item] of QUESTIONS.entries()) {
  const debut = Date.now();
  let resultat;

  try {
    resultat = await repondreAEleve({
      appelerModele,
      messageEleve: item.question,
    });
  } catch {
    resultat = { ok: false, erreur: "exception", texte: "" };
  }

  const duree = Date.now() - debut;
  const verification = resultat.tour?.verification?.statut;
  const lignes = resultat.tour?.lignes;
  const avertissements = resultat.tour?.avertissements ?? [];

  if (resultat.ok) reussies += 1;
  else echecs.push(`${item.id} (${resultat.erreur ?? "inconnu"})`);

  if (resultat.certain) certaines += 1;

  if (verification) {
    avecVerification += 1;
    statuts.set(verification, (statuts.get(verification) ?? 0) + 1);
  }

  if (avertissements.some((a) => a.startsWith("message:"))) {
    horsLimite += 1;
    lignesExcessives.push(item.id);
  }

  console.log(`\n[${index + 1}/${QUESTIONS.length}] ${item.id} — ${item.chapitre}`);
  console.log(`question : ${item.question}`);
  console.log(
    `résultat : ok=${resultat.ok} | certain=${resultat.certain ?? "-"} | ` +
      `vérification=${verification ?? "-"} | lignes=${lignes ?? "-"} | ${duree} ms`,
  );
  if (avertissements.length > 0) {
    console.log(`avertissements : ${avertissements.join(" ; ")}`);
  }
  console.log(`message :\n${resultat.texte || "(aucun)"}`);
  if (resultat.photo) console.log(`photo : ${resultat.photo}`);

  if (index < QUESTIONS.length - 1 && PAUSE_MS > 0) {
    await pause(PAUSE_MS);
  }
}

console.log("\n=== BILAN ===");
console.log(`questions : ${QUESTIONS.length}`);
console.log(`réussies : ${reussies}`);
console.log(`certaines : ${certaines}`);
console.log(`avec vérification : ${avecVerification}`);
console.log(
  `statuts de vérification : ${
    statuts.size > 0
      ? [...statuts].map(([statut, nombre]) => `${statut}=${nombre}`).join(", ")
      : "aucun"
  }`,
);
console.log(`messages au-delà de 8 lignes : ${horsLimite}${lignesExcessives.length ? ` (${lignesExcessives.join(", ")})` : ""}`);
console.log(`échecs : ${echecs.length > 0 ? echecs.join(", ") : "aucun"}`);

await fermerTravailleur();
process.exitCode = echecs.length > 0 || horsLimite > 0 ? 1 : 0;
