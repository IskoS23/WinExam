/**
 * Tests de la mémoire de conversation : bornes, isolation, remise à zéro.
 *
 * Lancement : cd bot && npm test
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  creerMemoire,
  MAX_CARACTERES,
  MAX_CONVERSATIONS,
  MAX_MESSAGES,
} from "../src/memoire.js";

describe("mémoire de conversation", () => {
  test("isole les conversations par élève", () => {
    const memoire = creerMemoire();
    memoire.ajouter(1, "user", "bonjour");
    memoire.ajouter(2, "user", "salut");

    assert.deepEqual(memoire.lire(1), [{ role: "user", content: "bonjour" }]);
    assert.deepEqual(memoire.lire(2), [{ role: "user", content: "salut" }]);
    assert.deepEqual(memoire.lire(3), []);
  });

  test("garde les derniers messages seulement", () => {
    const memoire = creerMemoire({ maxMessages: 4 });
    for (let i = 1; i <= 6; i += 1) {
      memoire.ajouter(1, "user", `message ${i}`);
    }

    assert.equal(memoire.taille(1), 4);
    assert.deepEqual(
      memoire.lire(1).map((message) => message.content),
      ["message 3", "message 4", "message 5", "message 6"],
    );
  });

  test("borne la taille d'un message", () => {
    const memoire = creerMemoire({ maxCaracteres: 20 });
    memoire.ajouter(1, "assistant", "a".repeat(100));

    const [message] = memoire.lire(1);
    assert.ok(message.content.length <= 20);
    assert.match(message.content, /…$/);
  });

  test("refuse les rôles inconnus, les vides et les chats absents", () => {
    const memoire = creerMemoire();
    assert.equal(memoire.ajouter(1, "system", "x"), false);
    assert.equal(memoire.ajouter(1, "user", "   "), false);
    assert.equal(memoire.ajouter(null, "user", "x"), false);
    assert.equal(memoire.taille(1), 0);
  });

  test("reinitialiser efface une conversation", () => {
    const memoire = creerMemoire();
    memoire.ajouter(1, "user", "bonjour");
    assert.equal(memoire.reinitialiser(1), true);
    assert.equal(memoire.taille(1), 0);
    assert.equal(memoire.reinitialiser(1), false);
  });

  test("lire renvoie une copie, pas la référence interne", () => {
    const memoire = creerMemoire();
    memoire.ajouter(1, "user", "bonjour");
    const copie = memoire.lire(1);
    copie[0].content = "modifié";
    assert.equal(memoire.lire(1)[0].content, "bonjour");
  });

  test("borne le nombre de conversations", () => {
    const memoire = creerMemoire({ maxConversations: 2 });
    memoire.ajouter(1, "user", "un");
    memoire.ajouter(2, "user", "deux");
    memoire.ajouter(3, "user", "trois");

    assert.equal(memoire.taille(1), 0);
    assert.equal(memoire.taille(2), 1);
    assert.equal(memoire.taille(3), 1);

    assert.equal(MAX_MESSAGES, 12);
    assert.equal(MAX_CARACTERES, 1200);
    assert.equal(MAX_CONVERSATIONS, 500);
  });
});
