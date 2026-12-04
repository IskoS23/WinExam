/**
 * Le prompt système est exécutable : chaque exemple JSON est validé par le
 * contrat, puis passé aux vrais outils Python. Un exemple faux casserait la
 * première réponse du modèle.
 *
 * Lancement : cd bot && npm test
 */

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, describe, test } from "node:test";

import { analyserReponse } from "../src/contrat.js";
import { graphique, supprimerImage } from "../src/graph.js";
import { PROMPT_SYSTEME } from "../src/llm.js";
import { fermerTravailleur } from "../src/python.js";
import { jouerTour } from "../src/tuteur.js";
import { verifier } from "../src/verify.js";

const SIGNATURE_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

let prompt;
let exemples;

async function charger() {
  prompt = await readFile(PROMPT_SYSTEME, "utf8");
  exemples = [...prompt.matchAll(/```json\n([\s\S]*?)```/g)].map((bloc) =>
    JSON.parse(bloc[1]),
  );
}

after(async () => {
  await fermerTravailleur();
});

describe("prompt système", () => {
  test("contient les règles devenues obligatoires", async () => {
    await charger();
    for (const extrait of [
      "objet JSON valide",
      "`*` explicite",
      "8 lignes",
      "resultat_attendu",
      "calcule",
      "confirme",
      "infirme",
      "indetermine",
      "`tableau`",
      "`-inf`",
      "`-oo`",
      "facteur intégrant",
      "identité remarquable",
      "Quelle est la dérivée",
    ]) {
      assert.ok(prompt.includes(extrait), `règle absente : ${extrait}`);
    }
    assert.ok(!prompt.includes("\\frac"), "pas de LaTeX");
  });

  test("chaque exemple respecte le contrat JSON", async () => {
    await charger();
    assert.ok(exemples.length >= 4, `${exemples.length} exemple(s)`);
    for (const [index, exemple] of exemples.entries()) {
      const analyse = analyserReponse(JSON.stringify(exemple));
      assert.equal(
        analyse.ok,
        true,
        `exemple ${index + 1} invalide : ${JSON.stringify(analyse.erreurs)}`,
      );
      assert.ok(analyse.lignes <= 8, `exemple ${index + 1} : plus de 8 lignes`);
    }
  });

  test("les vérifications des exemples passent les vrais outils", async () => {
    await charger();
    for (const exemple of exemples) {
      if (!exemple.verifier) continue;
      const verdict = await verifier(exemple.verifier);
      assert.ok(
        ["calcule", "confirme"].includes(verdict.statut),
        `exemple ${JSON.stringify(exemple.verifier)} → ${JSON.stringify(verdict)}`,
      );
    }
  });

  test("les graphiques des exemples produisent un PNG", async () => {
    await charger();
    let vus = 0;
    for (const exemple of exemples) {
      if (!exemple.graphique) continue;
      vus += 1;
      const trace = await graphique(exemple.graphique);
      assert.equal(
        trace.statut,
        "ok",
        `exemple ${JSON.stringify(exemple.graphique)} → ${JSON.stringify(trace)}`,
      );
      const debut = (await readFile(trace.fichier)).subarray(0, 8);
      assert.deepEqual(debut, SIGNATURE_PNG);
      await supprimerImage(trace);
    }
    assert.ok(vus >= 1, "aucun exemple graphique");
  });

  test("chaîne complète : modèle simulé → contrat → outil réel", async () => {
    await charger();
    const exemple = exemples.find((bloc) => bloc.verifier);
    const tour = await jouerTour({
      appelerModele: async () => ({
        texte: JSON.stringify(exemple),
        usage: { totalTokens: 0 },
      }),
      prompt,
      messageEleve: "calcule la limite en 1",
    });
    assert.equal(tour.ok, true, JSON.stringify(tour));
    assert.equal(tour.verification.statut, "confirme");
    assert.equal(tour.certain, true);
  });
});
