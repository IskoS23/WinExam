/**
 * Tests de la mise en forme Telegram : lignes et caractères bornés.
 *
 * Lancement : cd bot && npm test
 */

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  formaterMessageTelegram,
  LIMITE_CARACTERES,
  LIMITE_LIGNES,
} from "../src/message.js";

describe("message Telegram", () => {
  test("conserve un message court", () => {
    const texte = "Bien.\nQuelle est la dérivée de -3*x^2 ?";
    assert.equal(formaterMessageTelegram(texte), texte);
  });

  test("coupe après 8 lignes et signale la coupe", () => {
    const texte = Array.from({ length: 10 }, (_, i) => `ligne ${i + 1}`).join(
      "\n",
    );
    const sortie = formaterMessageTelegram(texte);
    assert.equal(sortie.split("\n").length, LIMITE_LIGNES);
    assert.match(sortie, /ligne 8…$/);
  });

  test("respecte la limite de caractères", () => {
    const sortie = formaterMessageTelegram("a".repeat(5000));
    assert.ok(sortie.length <= LIMITE_CARACTERES);
    assert.match(sortie, /…$/);
  });

  test("remplace une entrée non textuelle", () => {
    assert.match(formaterMessageTelegram(null), /recommence|réponse/i);
    assert.match(formaterMessageTelegram(""), /recommence|réponse/i);
  });
});
