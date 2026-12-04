/**
 * Tests du contrat JSON et de la couche IA (fournisseur injecté).
 *
 * Lancement : cd bot && npm test   (ou `node --test`)
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  analyserReponse,
  ACTIONS,
  CONFIANCE,
  TYPES_GRAPHIQUE,
  TYPES_VERIFIER,
} from "../src/contrat.js";
import {
  chargerPrompt,
  construireMessages,
  obtenirReponse,
} from "../src/llm.js";

function valide(extra = {}) {
  return {
    message: "Bien.\nQuelle est la dérivée de -3*x^2 ?",
    etape: "dérivée, terme 1",
    notion: "dérivation",
    attend_reponse: true,
    verifier: null,
    graphique: null,
    confiance: "haute",
    action: "continuer",
    ...extra,
  };
}

function texte(valeur) {
  return JSON.stringify(valeur);
}

describe("contrat — réponse nominale", () => {
  test("accepte un objet valide", () => {
    const analyse = analyserReponse(texte(valide()));
    assert.equal(analyse.ok, true, JSON.stringify(analyse.erreurs));
    assert.equal(analyse.reponse.confiance, "haute");
    assert.equal(analyse.lignes, 2);
    assert.deepEqual(analyse.avertissements, []);
  });

  test("accepte le JSON entouré d'espaces", () => {
    assert.equal(analyserReponse(`\n  ${texte(valide())}  \n`).ok, true);
  });

  test("refuse un JSON invalide et un non-objet", () => {
    assert.deepEqual(analyserReponse("pas du json"), {
      ok: false,
      erreurs: ["sortie: JSON invalide"],
    });
    assert.deepEqual(analyserReponse("[]"), {
      ok: false,
      erreurs: ["sortie: objet JSON attendu"],
    });
  });

  test("refuse un champ requis manquant et un champ inconnu", () => {
    const sansMessage = valide();
    delete sansMessage.message;
    const a = analyserReponse(texte(sansMessage));
    assert.equal(a.ok, false);
    assert.ok(a.erreurs.includes("message: champ requis"));

    const b = analyserReponse(texte(valide({ raison: "test" })));
    assert.equal(b.ok, false);
    assert.ok(b.erreurs.includes("raison: champ inconnu"));
  });

  test("refuse les valeurs hors énumération", () => {
    assert.equal(analyserReponse(texte(valide({ action: "autre" }))).ok, false);
    assert.equal(
      analyserReponse(texte(valide({ confiance: "certaine" }))).ok,
      false,
    );
  });

  test("signale un message de plus de 8 lignes sans le refuser", () => {
    const analyse = analyserReponse(
      texte(valide({ message: Array(9).fill("ligne").join("\n") })),
    );
    assert.equal(analyse.ok, true);
    assert.equal(analyse.lignes, 9);
    assert.match(analyse.avertissements.join(" "), /9 lignes/);
  });

  test("les constantes exportées sont cohérentes", () => {
    assert.deepEqual(
      [...ACTIONS],
      ["continuer", "exercice", "fin_section", "hors_sujet", "incompris"],
    );
    assert.deepEqual([...CONFIANCE], ["haute", "moyenne", "basse"]);
    assert.ok(TYPES_VERIFIER.includes("integrale"));
    assert.deepEqual([...TYPES_GRAPHIQUE], ["courbe", "tableau"]);
  });
});

describe("contrat — verifier", () => {
  test("normalise reponse_attendue en resultat_attendu", () => {
    const analyse = analyserReponse(
      texte(
        valide({
          verifier: {
            type: "derivee",
            expression: "-3*x^2+2*x-3",
            reponse_attendue: "-6*x+2",
          },
        }),
      ),
    );
    assert.equal(analyse.ok, true, JSON.stringify(analyse.erreurs));
    assert.deepEqual(analyse.reponse.verifier, {
      type: "derivee",
      expression: "-3*x^2+2*x-3",
      resultat_attendu: "-6*x+2",
    });
  });

  test("refuse les deux alias à la fois", () => {
    const analyse = analyserReponse(
      texte(
        valide({
          verifier: {
            type: "derivee",
            expression: "x^2",
            resultat_attendu: "2*x",
            reponse_attendue: "2*x",
          },
        }),
      ),
    );
    assert.equal(analyse.ok, false);
    assert.match(analyse.erreurs.join(" "), /exclusifs/);
  });

  test("limite exige vers, integrale exige bornes", () => {
    const sansVers = analyserReponse(
      texte(valide({ verifier: { type: "limite", expression: "1/x" } })),
    );
    assert.equal(sansVers.ok, false);
    assert.ok(sansVers.erreurs.includes("verifier.vers: requis pour limite"));

    const sansBornes = analyserReponse(
      texte(valide({ verifier: { type: "integrale", expression: "x^2" } })),
    );
    assert.equal(sansBornes.ok, false);
    assert.ok(
      sansBornes.erreurs.includes("verifier.bornes: requis pour integrale"),
    );
  });

  test("refuse vers hors limite/suite et bornes hors integrale", () => {
    const avecVers = analyserReponse(
      texte(
        valide({
          verifier: { type: "derivee", expression: "x^2", vers: 1 },
        }),
      ),
    );
    assert.equal(avecVers.ok, false);
    assert.ok(avecVers.erreurs.includes("verifier.vers: réservé à limite/suite"));

    const avecBornes = analyserReponse(
      texte(
        valide({
          verifier: { type: "calcul", expression: "x^2", bornes: [0, 1] },
        }),
      ),
    );
    assert.equal(avecBornes.ok, false);
    assert.ok(
      avecBornes.erreurs.includes("verifier.bornes: réservé à integrale"),
    );
  });
});

describe("contrat — graphique", () => {
  test("normalise fonction en expression et ignore sortie", () => {
    const analyse = analyserReponse(
      texte(
        valide({
          graphique: {
            fonction: "x^2",
            intervalle: [-2, 2],
            sortie: "/tmp/interdit.png",
          },
        }),
      ),
    );
    assert.equal(analyse.ok, true, JSON.stringify(analyse.erreurs));
    assert.deepEqual(analyse.reponse.graphique, {
      type: "courbe",
      expression: "x^2",
      intervalle: [-2, 2],
    });
    assert.match(analyse.avertissements.join(" "), /sortie.*ignoré/);
  });

  test("refuse expression et fonction ensemble, ou aucune", () => {
    const deux = analyserReponse(
      texte(
        valide({
          graphique: {
            expression: "x",
            fonction: "x",
            intervalle: [-1, 1],
          },
        }),
      ),
    );
    assert.equal(deux.ok, false);

    const aucun = analyserReponse(
      texte(valide({ graphique: { intervalle: [-1, 1] } })),
    );
    assert.equal(aucun.ok, false);
  });

  test("refuse un intervalle non croissant ou infini", () => {
    const inverse = analyserReponse(
      texte(
        valide({ graphique: { expression: "x", intervalle: [1, -1] } }),
      ),
    );
    assert.equal(inverse.ok, false);
    assert.match(inverse.erreurs.join(" "), /croissant/);

    assert.equal(
      analyserReponse(
        texte(
          valide({ graphique: { expression: "x", intervalle: [0, Infinity] } }),
        ),
      ).ok,
      false,
    );
  });
});

describe("llm — prompt et appel", () => {
  test("le prompt système décrit le JSON et la limite de 8 lignes", async () => {
    const prompt = await chargerPrompt();
    assert.match(prompt, /objet JSON valide/);
    assert.match(prompt, /8 lignes/);
    assert.match(prompt, /resultat_attendu/);
    assert.match(prompt, /`\*` explicite/);
  });

  test("construit system + historique + élève, dans cet ordre", () => {
    const messages = construireMessages({
      prompt: "SYSTEME",
      historique: [
        { role: "user", content: "Bonjour" },
        { role: "assistant", content: "Salut" },
      ],
      messageEleve: "Factorise x^2-1",
    });
    assert.deepEqual(
      messages.map((m) => m.role),
      ["system", "user", "assistant", "user"],
    );
    assert.equal(messages.at(-1).content, "Factorise x^2-1");
  });

  test("renvoie la réponse validée avec le texte et l'usage", async () => {
    const attendu = valide();
    const resultat = await obtenirReponse({
      appelerModele: async (messages) => {
        assert.equal(messages[0].content, "PROMPT");
        return { texte: texte(attendu), usage: { totalTokens: 42 } };
      },
      prompt: "PROMPT",
      messageEleve: "Factorise x^2-1",
    });
    assert.equal(resultat.ok, true, JSON.stringify(resultat));
    assert.equal(resultat.reponse.message, attendu.message);
    assert.deepEqual(resultat.usage, { totalTokens: 42 });
  });

  test("sortie invalide : reponse_invalide, sans exception", async () => {
    const resultat = await obtenirReponse({
      appelerModele: async () => '{"message": "seul"}',
      prompt: "PROMPT",
      messageEleve: "Bonjour",
    });
    assert.equal(resultat.ok, false);
    assert.equal(resultat.erreur, "reponse_invalide");
    assert.ok(Array.isArray(resultat.erreurs));
  });

  test("panne du modèle : modele_indisponible, sans exception", async () => {
    const resultat = await obtenirReponse({
      appelerModele: async () => {
        throw new Error("réseau");
      },
      prompt: "PROMPT",
      messageEleve: "Bonjour",
    });
    assert.deepEqual(resultat, {
      ok: false,
      erreur: "modele_indisponible",
      detail: "réseau",
    });
  });

  test("configuration incomplète refusée proprement", async () => {
    assert.equal((await obtenirReponse({ messageEleve: "x" })).erreur, "configuration");
    assert.equal(
      (await obtenirReponse({ appelerModele: async () => "", messageEleve: "  " }))
        .erreur,
      "entree",
    );
  });
});
