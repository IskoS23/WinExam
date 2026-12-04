/**
 * Tests du tour de réponse côté bot : LLM, contrat JSON et erreurs visibles.
 *
 * Lancement : cd bot && npm test
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { messagePourErreur, repondreAEleve } from "../src/reponse.js";

function reponseValide(extra = {}) {
  return JSON.stringify({
    message: "Bien.\nQuelle est la dérivée de -3*x^2 ?",
    etape: "dérivée, terme 1",
    notion: "dérivation",
    attend_reponse: true,
    verifier: null,
    graphique: null,
    confiance: "haute",
    action: "continuer",
    ...extra,
  });
}

describe("réponse au Telegram", () => {
  test("transmet la question au modèle et renvoie son message", async () => {
    let messagesVus;
    const resultat = await repondreAEleve({
      appelerModele: async (messages) => {
        messagesVus = messages;
        return reponseValide();
      },
      prompt: "PROMPT",
      messageEleve: "dérive -3*x^2",
    });

    assert.equal(resultat.ok, true);
    assert.equal(messagesVus.at(-1).content, "dérive -3*x^2");
    assert.equal(
      resultat.texte,
      "Bien.\nQuelle est la dérivée de -3*x^2 ?",
    );
  });

  test("réponse JSON invalide : message clair, sans détail technique", async () => {
    const resultat = await repondreAEleve({
      appelerModele: async () => '{"message": "seul"}',
      prompt: "PROMPT",
      messageEleve: "x",
    });

    assert.equal(resultat.ok, false);
    assert.equal(resultat.erreur, "reponse_invalide");
    assert.match(resultat.texte, /reformule/i);
    assert.doesNotMatch(resultat.texte, /champ requis|JSON/);
  });

  test("configuration absente : message explicite", async () => {
    const resultat = await repondreAEleve({ messageEleve: "x" });
    assert.equal(resultat.ok, false);
    assert.equal(resultat.erreur, "configuration");
    assert.match(resultat.texte, /configuré/i);
  });

  test("HTTP 429 : message de limite, sans secret", async () => {
    const resultat = await repondreAEleve({
      appelerModele: async () => {
        const erreur = new Error("modèle HTTP 429: rate limited");
        erreur.code = "limite_atteinte";
        throw erreur;
      },
      prompt: "PROMPT",
      messageEleve: "x",
    });

    assert.equal(resultat.ok, false);
    assert.equal(resultat.erreur, "modele_indisponible");
    assert.match(resultat.texte, /trop de demandes/i);
  });

  test("erreur de clé : message générique, clé absente", async () => {
    const resultat = await repondreAEleve({
      appelerModele: async () => {
        throw new Error("modèle HTTP 401: clé sk-secret-test refusée");
      },
      prompt: "PROMPT",
      messageEleve: "x",
    });

    assert.equal(resultat.ok, false);
    assert.match(resultat.texte, /joindre le modèle/i);
    assert.doesNotMatch(resultat.texte, /sk-secret-test|401/);
  });

  test("messagePourErreur reconnaît aussi un detail 429", () => {
    assert.match(
      messagePourErreur({
        erreur: "modele_indisponible",
        detail: "modèle HTTP 429",
      }),
      /trop de demandes/i,
    );
  });

  test("une vérification confirmée garde le message du modèle", async () => {
    const resultat = await repondreAEleve({
      appelerModele: async () =>
        reponseValide({
          message: "La dérivée de x^2 est 2*x.",
          verifier: {
            type: "derivee",
            expression: "x^2",
            resultat_attendu: "2*x",
          },
        }),
      outils: {
        verifier: async () => ({ statut: "confirme", resultat: "2*x" }),
      },
      prompt: "PROMPT",
      messageEleve: "dérive x^2",
    });

    assert.equal(resultat.ok, true);
    assert.equal(resultat.certain, true);
    assert.equal(resultat.texte, "La dérivée de x^2 est 2*x.");
    assert.equal(resultat.photo, null);
  });

  test("une vérification infirmée remplace le message", async () => {
    const resultat = await repondreAEleve({
      appelerModele: async () =>
        reponseValide({
          message: "La dérivée de x^2 est 3*x.",
          verifier: {
            type: "derivee",
            expression: "x^2",
            resultat_attendu: "3*x",
          },
        }),
      outils: {
        verifier: async () => ({ statut: "infirme", resultat: "2*x" }),
      },
      prompt: "PROMPT",
      messageEleve: "dérive x^2",
    });

    assert.equal(resultat.ok, true);
    assert.equal(resultat.certain, false);
    assert.match(resultat.texte, /non vérifié/i);
    assert.doesNotMatch(resultat.texte, /3\*x/);
  });

  test("une confiance basse remplace le message", async () => {
    const resultat = await repondreAEleve({
      appelerModele: async () =>
        reponseValide({
          message: "La dérivée de x^2 est 2*x.",
          confiance: "basse",
        }),
      prompt: "PROMPT",
      messageEleve: "dérive x^2",
    });

    assert.equal(resultat.ok, true);
    assert.equal(resultat.certain, false);
    assert.match(resultat.texte, /non vérifié/i);
    assert.doesNotMatch(resultat.texte, /2\*x/);
  });

  test("une confiance basse reste non certaine même si la vérification confirme", async () => {
    const resultat = await repondreAEleve({
      appelerModele: async () =>
        reponseValide({
          message: "La dérivée de x^2 est 2*x.",
          confiance: "basse",
          verifier: {
            type: "derivee",
            expression: "x^2",
            resultat_attendu: "2*x",
          },
        }),
      outils: {
        verifier: async () => ({ statut: "confirme", resultat: "2*x" }),
      },
      prompt: "PROMPT",
      messageEleve: "dérive x^2",
    });

    assert.equal(resultat.ok, true);
    assert.equal(resultat.certain, false);
    assert.match(resultat.texte, /non vérifié/i);
  });

  test("un tracé réussi remonte le chemin de la photo", async () => {
    const resultat = await repondreAEleve({
      appelerModele: async () =>
        reponseValide({
          graphique: { type: "courbe", expression: "x^2", intervalle: [-2, 2] },
        }),
      outils: {
        graphique: async () => ({ statut: "ok", fichier: "/tmp/x.png" }),
      },
      prompt: "PROMPT",
      messageEleve: "trace x^2",
    });

    assert.equal(resultat.ok, true);
    assert.equal(resultat.photo, "/tmp/x.png");
  });

  test("un tracé en échec ne remonte pas de photo", async () => {
    const resultat = await repondreAEleve({
      appelerModele: async () =>
        reponseValide({
          graphique: { type: "courbe", expression: "x^2", intervalle: [-2, 2] },
        }),
      outils: {
        graphique: async () => ({ statut: "indetermine", detail: "échec" }),
      },
      prompt: "PROMPT",
      messageEleve: "trace x^2",
    });

    assert.equal(resultat.ok, true);
    assert.equal(resultat.photo, null);
  });
});
