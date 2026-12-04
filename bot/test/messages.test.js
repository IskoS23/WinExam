/**
 * Tests de la première réponse Telegram, sans réseau ni token.
 *
 * Lancement : cd bot && npm test
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { estCommandeStart, TEXTE_BIENVENUE } from "../src/messages.js";

const ATTENDU =
  "Bienvenue sur WinExam ! 📚\n" +
  "Ton assistant de révision en mathématiques Terminale D.\n" +
  "Nous allons progresser ensemble.";

describe("commande /start", () => {
  test("le message de bienvenue est exactement celui demandé", () => {
    assert.equal(TEXTE_BIENVENUE, ATTENDU);
  });

  test("reconnaît /start avec le nom du bot, la casse et les espaces", () => {
    for (const texte of [
      "/start",
      "/start@WinExam_CI_bot",
      "/START",
      "  /start  ",
      "/start maintenant",
    ]) {
      assert.equal(estCommandeStart(texte), true, texte);
    }
  });

  test("ne confond pas une commande voisine avec /start", () => {
    for (const texte of ["/startfoo", "/demarrer", "bonjour", "", null, undefined]) {
      assert.equal(estCommandeStart(texte), false, String(texte));
    }
  });
});
