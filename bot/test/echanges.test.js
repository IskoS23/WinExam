/**
 * Tests du gestionnaire Telegram sans réseau : /start, LLM, erreurs, anti-spam.
 *
 * Lancement : cd bot && npm test
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  creerGestionnaire,
  DELAI_ENTRE_QUESTIONS_MS,
} from "../src/echanges.js";
import { TEXTE_BIENVENUE } from "../src/messages.js";

function reponseValide(message = "Bien.\nQuelle est la dérivée ?") {
  return JSON.stringify({
    message,
    etape: "dérivée",
    notion: "dérivation",
    attend_reponse: true,
    verifier: null,
    graphique: null,
    confiance: "haute",
    action: "continuer",
  });
}

function reponseAvec(extra = {}) {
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

function journalSilencieux() {
  return { log() {}, error() {} };
}

describe("gestionnaire Telegram", () => {
  test("/start envoie le message de bienvenue sans appeler le modèle", async () => {
    let appelsModele = 0;
    const envoyes = [];
    const gerer = creerGestionnaire({
      appelerModele: async () => {
        appelsModele += 1;
        return reponseValide();
      },
      envoyer: async (chatId, texte) => {
        envoyes.push({ chatId, texte });
      },
      journal: journalSilencieux(),
    });

    await gerer({ chat: { id: 42 }, text: "  /start@WinExam_CI_bot  " });

    assert.equal(appelsModele, 0);
    assert.deepEqual(envoyes, [{ chatId: 42, texte: TEXTE_BIENVENUE }]);
  });

  test("une question est envoyée au modèle puis sa réponse à Telegram", async () => {
    const envoyes = [];
    let messageVu;
    const gerer = creerGestionnaire({
      appelerModele: async (messages) => {
        messageVu = messages.at(-1).content;
        return reponseValide("Bien.\nQuelle est la dérivée de -3*x^2 ?");
      },
      envoyer: async (chatId, texte) => {
        envoyes.push({ chatId, texte });
      },
      journal: journalSilencieux(),
    });

    await gerer({ chat: { id: 7 }, text: "dérive -3*x^2" });

    assert.equal(messageVu, "dérive -3*x^2");
    assert.deepEqual(envoyes, [
      { chatId: 7, texte: "Bien.\nQuelle est la dérivée de -3*x^2 ?" },
    ]);
  });

  test("deux questions trop rapprochées : la seconde attend", async () => {
    let instant = 10_000;
    let appelsModele = 0;
    const envoyes = [];
    const gerer = creerGestionnaire({
      appelerModele: async () => {
        appelsModele += 1;
        return reponseValide();
      },
      envoyer: async (chatId, texte) => {
        envoyes.push(texte);
      },
      journal: journalSilencieux(),
      maintenant: () => instant,
    });

    await gerer({ chat: { id: 1 }, text: "première" });
    await gerer({ chat: { id: 1 }, text: "deuxième" });
    assert.equal(appelsModele, 1);
    assert.match(envoyes.at(-1), /Attends un petit peu/);

    instant += DELAI_ENTRE_QUESTIONS_MS + 1;
    await gerer({ chat: { id: 1 }, text: "troisième" });
    assert.equal(appelsModele, 2);
  });

  test("message vide : demande une question en texte", async () => {
    let appelsModele = 0;
    const envoyes = [];
    const gerer = creerGestionnaire({
      appelerModele: async () => {
        appelsModele += 1;
        return reponseValide();
      },
      envoyer: async (chatId, texte) => {
        envoyes.push(texte);
      },
      journal: journalSilencieux(),
    });

    await gerer({ chat: { id: 3 }, text: "   " });
    assert.equal(appelsModele, 0);
    assert.match(envoyes[0], /question en texte/);
  });

  test("une panne du modèle ne fuit ni secret ni détail dans les journaux", async () => {
    const logs = [];
    const envoyes = [];
    const journal = {
      log: (...args) => logs.push(args.join(" ")),
      error: (...args) => logs.push(args.join(" ")),
    };
    const gerer = creerGestionnaire({
      appelerModele: async () => {
        throw new Error("modèle HTTP 401: clé sk-secret-test refusée");
      },
      envoyer: async (chatId, texte) => {
        envoyes.push(texte);
      },
      journal,
    });

    await gerer({ chat: { id: 9 }, text: "bonjour" });

    assert.match(envoyes[0], /joindre le modèle/i);
    assert.doesNotMatch(logs.join(" "), /sk-secret-test|401/);
  });

  test("la mémoire transmet les tours précédents au modèle", async () => {
    const vus = [];
    let instant = 0;
    const gerer = creerGestionnaire({
      appelerModele: async (messages) => {
        vus.push(messages);
        return reponseValide(`réponse ${vus.length}`);
      },
      envoyer: async () => {},
      journal: journalSilencieux(),
      maintenant: () => (instant += 5_000),
    });

    await gerer({ chat: { id: 11 }, text: "première question" });
    await gerer({ chat: { id: 11 }, text: "deuxième question" });

    assert.equal(vus[1].length, 4);
    assert.deepEqual(
      vus[1].slice(1).map((message) => [message.role, message.content]),
      [
        ["user", "première question"],
        ["assistant", "réponse 1"],
        ["user", "deuxième question"],
      ],
    );
  });

  test("/start remet la mémoire de la conversation à zéro", async () => {
    const vus = [];
    let instant = 0;
    const gerer = creerGestionnaire({
      appelerModele: async (messages) => {
        vus.push(messages);
        return reponseValide();
      },
      envoyer: async () => {},
      journal: journalSilencieux(),
      maintenant: () => (instant += 5_000),
    });

    await gerer({ chat: { id: 12 }, text: "avant" });
    await gerer({ chat: { id: 12 }, text: "/start" });
    await gerer({ chat: { id: 12 }, text: "après" });

    assert.equal(vus.at(-1).length, 2);
    assert.equal(vus.at(-1)[1].content, "après");
  });

  test("un calcul infirmé remplace le message du modèle", async () => {
    const envoyes = [];
    const gerer = creerGestionnaire({
      appelerModele: async () =>
        reponseAvec({
          message: "La dérivée est 2*x.",
          verifier: {
            type: "derivee",
            expression: "x^2",
            resultat_attendu: "2*x",
          },
        }),
      outils: {
        verifier: async () => ({ statut: "infirme", resultat: "3*x" }),
      },
      envoyer: async (chatId, texte) => {
        envoyes.push(texte);
      },
      journal: journalSilencieux(),
    });

    await gerer({ chat: { id: 13 }, text: "dérive x^2" });

    assert.match(envoyes[0], /non vérifié/i);
    assert.doesNotMatch(envoyes[0], /La dérivée est 2\*x/);
  });

  test("un tracé est envoyé puis supprimé", async () => {
    const photo = [];
    const supprimes = [];
    const gerer = creerGestionnaire({
      appelerModele: async () =>
        reponseAvec({
          graphique: { type: "courbe", expression: "x^2", intervalle: [-2, 2] },
        }),
      outils: {
        graphique: async () => ({ statut: "ok", fichier: "/tmp/faux.png" }),
      },
      envoyer: async () => {},
      envoyerPhoto: async (chatId, chemin) => {
        photo.push({ chatId, chemin });
      },
      supprimerImage: async (reponse) => {
        supprimes.push(reponse.fichier);
        return true;
      },
      journal: journalSilencieux(),
    });

    await gerer({ chat: { id: 14 }, text: "trace x^2" });

    assert.deepEqual(photo, [{ chatId: 14, chemin: "/tmp/faux.png" }]);
    assert.deepEqual(supprimes, ["/tmp/faux.png"]);
  });

  test("le PNG est supprimé même si l'envoi de la photo échoue", async () => {
    const supprimes = [];
    const gerer = creerGestionnaire({
      appelerModele: async () =>
        reponseAvec({
          graphique: { type: "courbe", expression: "x^2", intervalle: [-2, 2] },
        }),
      outils: {
        graphique: async () => ({ statut: "ok", fichier: "/tmp/faux.png" }),
      },
      envoyer: async () => {},
      envoyerPhoto: async () => {
        throw new Error("Telegram indisponible");
      },
      supprimerImage: async (reponse) => {
        supprimes.push(reponse.fichier);
        return true;
      },
      journal: journalSilencieux(),
    });

    await gerer({ chat: { id: 15 }, text: "trace x^2" });
    assert.deepEqual(supprimes, ["/tmp/faux.png"]);
  });
});
