/**
 * Tests de l'orchestration d'un tour, outils injectés (pas de Python).
 *
 * Lancement : cd bot && npm test
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { jouerTour, peutAfficherCommeCertain } from "../src/tuteur.js";

function reponse(extra = {}) {
  return JSON.stringify({
    message: "Bien.\nContinue.",
    etape: "étape 1",
    notion: "dérivation",
    attend_reponse: true,
    verifier: null,
    graphique: null,
    confiance: "haute",
    action: "continuer",
    ...extra,
  });
}

function modele(texte) {
  return async () => texte;
}

describe("tuteur — outils et certitude", () => {
  test("déclenche verifier et remonte le verdict", async () => {
    let vu;
    const resultat = await jouerTour({
      appelerModele: modele(
        reponse({
          verifier: {
            type: "derivee",
            expression: "x^2",
            resultat_attendu: "2*x",
          },
        }),
      ),
      prompt: "PROMPT",
      messageEleve: "dérive x^2",
      outils: {
        verifier: async (entree) => {
          vu = entree;
          return { statut: "confirme", resultat: "2*x" };
        },
      },
    });

    assert.equal(resultat.ok, true);
    assert.deepEqual(vu, {
      type: "derivee",
      expression: "x^2",
      resultat_attendu: "2*x",
    });
    assert.deepEqual(resultat.verification, {
      statut: "confirme",
      resultat: "2*x",
    });
    assert.equal(resultat.certain, true);
  });

  test("déclenche graphique et remonte le tracé", async () => {
    let vu;
    const resultat = await jouerTour({
      appelerModele: modele(
        reponse({
          graphique: { expression: "x^2", intervalle: [-2, 2] },
        }),
      ),
      prompt: "PROMPT",
      messageEleve: "trace x^2",
      outils: {
        graphique: async (entree) => {
          vu = entree;
          return { statut: "ok", fichier: "/tmp/x.png" };
        },
      },
    });

    assert.deepEqual(vu, { type: "courbe", expression: "x^2", intervalle: [-2, 2] });
    assert.deepEqual(resultat.trace, { statut: "ok", fichier: "/tmp/x.png" });
  });

  test("un outil qui lève devient indetermine, sans casser le tour", async () => {
    const resultat = await jouerTour({
      appelerModele: modele(
        reponse({ verifier: { type: "derivee", expression: "x^2" } }),
      ),
      prompt: "PROMPT",
      messageEleve: "dérive",
      outils: {
        verifier: async () => {
          throw new Error("boom");
        },
      },
    });

    assert.equal(resultat.ok, true);
    assert.deepEqual(resultat.verification, {
      statut: "indetermine",
      detail: "outil en erreur",
    });
    assert.equal(resultat.certain, false);
  });

  test("sortie modèle invalide : aucun outil appelé", async () => {
    let appele = false;
    const resultat = await jouerTour({
      appelerModele: modele('{"message": "seul"}'),
      prompt: "PROMPT",
      messageEleve: "x",
      outils: {
        verifier: async () => {
          appele = true;
        },
      },
    });

    assert.equal(resultat.ok, false);
    assert.equal(resultat.erreur, "reponse_invalide");
    assert.equal(appele, false);
  });

  test("peutAfficherCommeCertain suit le contrat", () => {
    assert.equal(
      peutAfficherCommeCertain({ reponse: { confiance: "haute", verifier: null } }),
      true,
    );
    assert.equal(
      peutAfficherCommeCertain({ reponse: { confiance: "basse", verifier: null } }),
      false,
    );
    assert.equal(
      peutAfficherCommeCertain({
        reponse: { confiance: "haute", verifier: { type: "derivee" } },
        verification: { statut: "calcule" },
      }),
      true,
    );
    assert.equal(
      peutAfficherCommeCertain({
        reponse: { confiance: "haute", verifier: { type: "derivee" } },
        verification: { statut: "infirme" },
      }),
      false,
    );
    assert.equal(
      peutAfficherCommeCertain({
        reponse: { confiance: "haute", verifier: { type: "derivee" } },
        verification: null,
      }),
      false,
    );
  });
});
