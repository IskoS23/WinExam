/**
 * Tests de l'adaptateur OpenAI-compatible, avec un `fetch` injecté.
 *
 * Lancement : cd bot && npm test
 */

import assert from "node:assert/strict";
import { createServer } from "node:http";
import { after, before, describe, test } from "node:test";

import {
  creerAppelModele,
  estLimiteAtteinte,
} from "../src/fournisseur.js";
import { obtenirReponse } from "../src/llm.js";

function reponseFactice(donnees, { ok = true, status = 200, texte = "" } = {}) {
  return {
    ok,
    status,
    json: async () => donnees,
    text: async () => texte,
  };
}

function completion(contenu, usage = { total_tokens: 10 }) {
  return {
    choices: [{ message: { role: "assistant", content: contenu } }],
    usage,
  };
}

const CONFIG = {
  baseUrl: "https://exemple.test/v1/",
  apiKey: "sk-secret-test",
  modele: "modele-test",
};

describe("fournisseur — requête", () => {
  test("construit l'URL, les en-têtes et le corps OpenAI", async () => {
    let vu;
    const appeler = creerAppelModele({
      ...CONFIG,
      fetchImpl: async (url, init) => {
        vu = { url, init };
        return reponseFactice(completion("ok"));
      },
    });

    const resultat = await appeler(
      [{ role: "user", content: "Bonjour" }],
      { temperature: 0.2, maxTokens: 128 },
    );

    assert.equal(vu.url, "https://exemple.test/v1/chat/completions");
    assert.equal(vu.init.method, "POST");
    assert.equal(vu.init.headers.authorization, "Bearer sk-secret-test");
    assert.deepEqual(JSON.parse(vu.init.body), {
      model: "modele-test",
      messages: [{ role: "user", content: "Bonjour" }],
      temperature: 0.2,
      max_tokens: 128,
    });
    assert.deepEqual(resultat, {
      texte: "ok",
      usage: { total_tokens: 10 },
    });
  });

  test("jsonMode ajoute response_format", async () => {
    let corps;
    const appeler = creerAppelModele({
      ...CONFIG,
      jsonMode: true,
      fetchImpl: async (_url, init) => {
        corps = JSON.parse(init.body);
        return reponseFactice(completion("{}"));
      },
    });

    await appeler([{ role: "user", content: "x" }]);
    assert.deepEqual(corps.response_format, { type: "json_object" });
  });

  test("configuration incomplète refusée", async () => {
    const appeler = creerAppelModele({
      baseUrl: "",
      apiKey: "",
      modele: "",
      fetchImpl: async () => reponseFactice(completion("x")),
    });
    await assert.rejects(
      appeler([{ role: "user", content: "x" }]),
      /configuration LLM incomplète/,
    );
  });

  test("messages vides refusés", async () => {
    const appeler = creerAppelModele({
      ...CONFIG,
      fetchImpl: async () => reponseFactice(completion("x")),
    });
    await assert.rejects(appeler([]), /messages requis/);
  });
});

describe("fournisseur — erreurs", () => {
  test("HTTP non 2xx rejeté, clé masquée", async () => {
    const appeler = creerAppelModele({
      ...CONFIG,
      fetchImpl: async () =>
        reponseFactice(null, {
          ok: false,
          status: 401,
          texte: "clé sk-secret-test refusée",
        }),
    });

    await assert.rejects(
      appeler([{ role: "user", content: "x" }]),
      (erreur) => {
        assert.match(erreur.message, /HTTP 401/);
        assert.doesNotMatch(erreur.message, /sk-secret-test/);
        assert.match(erreur.message, /\*\*\*/);
        return true;
      },
    );
  });

  test("HTTP 429 marqué comme limite atteinte", async () => {
    const appeler = creerAppelModele({
      ...CONFIG,
      fetchImpl: async () =>
        reponseFactice(null, {
          ok: false,
          status: 429,
          texte: "rate limited",
        }),
    });

    await assert.rejects(
      appeler([{ role: "user", content: "x" }]),
      (erreur) => {
        assert.equal(erreur.code, "limite_atteinte");
        assert.equal(estLimiteAtteinte(erreur), true);
        assert.match(erreur.message, /HTTP 429/);
        return true;
      },
    );
  });

  test("panne réseau propagée", async () => {
    const appeler = creerAppelModele({
      ...CONFIG,
      fetchImpl: async () => {
        throw new Error("réseau");
      },
    });
    await assert.rejects(
      appeler([{ role: "user", content: "x" }]),
      /réseau/,
    );
  });

  test("délai dépassé", async () => {
    const appeler = creerAppelModele({
      ...CONFIG,
      delai: 30,
      fetchImpl: (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener("abort", () =>
            reject(new Error("aborted")),
          );
        }),
    });
    await assert.rejects(
      appeler([{ role: "user", content: "x" }]),
      /délai du modèle dépassé/,
    );
  });

  test("corps illisible et texte absent rejetés", async () => {
    const sansTexte = creerAppelModele({
      ...CONFIG,
      fetchImpl: async () => reponseFactice({ choices: [] }),
    });
    await assert.rejects(
      sansTexte([{ role: "user", content: "x" }]),
      /sans texte/,
    );

    const illisible = creerAppelModele({
      ...CONFIG,
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        json: async () => {
          throw new Error("json");
        },
        text: async () => "",
      }),
    });
    await assert.rejects(
      illisible([{ role: "user", content: "x" }]),
      /illisible/,
    );
  });
});

describe("fournisseur — intégration avec la couche IA", () => {
  test("un tour complet rend une réponse validée", async () => {
    const json = JSON.stringify({
      message: "Bien.\nQuelle est la dérivée ?",
      etape: "dérivée",
      notion: "dérivation",
      attend_reponse: true,
      verifier: null,
      graphique: null,
      confiance: "haute",
      action: "continuer",
    });
    const appeler = creerAppelModele({
      ...CONFIG,
      fetchImpl: async () => reponseFactice(completion(json)),
    });

    const resultat = await obtenirReponse({
      appelerModele: appeler,
      prompt: "PROMPT",
      messageEleve: "Factorise",
    });

    assert.equal(resultat.ok, true, JSON.stringify(resultat));
    assert.equal(resultat.reponse.action, "continuer");
    assert.deepEqual(resultat.usage, { total_tokens: 10 });
  });
});

describe("fournisseur — connexion HTTP réelle", () => {
  let serveur;
  let baseUrl;
  let vu;

  before(async () => {
    serveur = createServer((requete, reponse) => {
      let corps = "";
      requete.setEncoding("utf8");
      requete.on("data", (bloc) => {
        corps += bloc;
      });
      requete.on("end", () => {
        vu = {
          url: requete.url,
          methode: requete.method,
          authorization: requete.headers.authorization,
          corps: JSON.parse(corps),
        };
        reponse.writeHead(200, { "content-type": "application/json" });
        reponse.end(JSON.stringify(completion("connecté")));
      });
    });

    await new Promise((resolve) =>
      serveur.listen(0, "127.0.0.1", resolve),
    );
    baseUrl = `http://127.0.0.1:${serveur.address().port}/v1`;
  });

  after(async () => {
    serveur?.closeAllConnections?.();
    await new Promise((resolve) => serveur.close(resolve));
  });

  test("utilise fetch natif vers /chat/completions", async () => {
    const appeler = creerAppelModele({
      baseUrl,
      apiKey: "sk-test",
      modele: "modele-test",
    });

    const resultat = await appeler([{ role: "user", content: "Bonjour" }]);

    assert.deepEqual(resultat, {
      texte: "connecté",
      usage: { total_tokens: 10 },
    });
    assert.equal(vu.url, "/v1/chat/completions");
    assert.equal(vu.methode, "POST");
    assert.equal(vu.authorization, "Bearer sk-test");
    assert.equal(vu.corps.model, "modele-test");
  });
});
