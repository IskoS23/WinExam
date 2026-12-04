/**
 * Tests du chargement `.env.local` : compléter sans écraser ni exposer.
 *
 * Lancement : cd bot && npm test
 */

import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";

import {
  chargerEnvLocal,
  completerEnvironnement,
  ENV_LOCAL,
} from "../src/environnement.js";

let dossier;

before(async () => {
  dossier = await mkdtemp(path.join(os.tmpdir(), "winexam-env-"));
});

after(async () => {
  await rm(dossier, { recursive: true, force: true });
});

describe("environnement du bot", () => {
  test(".env.local pointe la racine du projet", () => {
    assert.match(ENV_LOCAL, /WinExam[\\/]\.env\.local$/);
  });

  test("complète les variables absentes ou vides", () => {
    const env = { LLM_API_KEY: "", LLM_MODEL: "déjà-là" };
    const ajouts = completerEnvironnement(
      'LLM_API_KEY="sk-test"\nLLM_MODEL=autre\nTELEGRAM_BOT_TOKEN=token\n',
      env,
    );

    assert.deepEqual(ajouts.sort(), ["LLM_API_KEY", "TELEGRAM_BOT_TOKEN"]);
    assert.equal(env.LLM_API_KEY, "sk-test");
    assert.equal(env.LLM_MODEL, "déjà-là");
    assert.equal(env.TELEGRAM_BOT_TOKEN, "token");
  });

  test("ignore les valeurs vides et les lignes invalides", () => {
    const env = {};
    const ajouts = completerEnvironnement(
      "LLM_API_KEY=\nLLM_MODEL=\nTELEGRAM_BOT_TOKEN=ok\n",
      env,
    );
    assert.deepEqual(ajouts, ["TELEGRAM_BOT_TOKEN"]);
    assert.equal(env.LLM_API_KEY, undefined);
    assert.equal(env.LLM_MODEL, undefined);
  });

  test("ne renvoie jamais les valeurs", () => {
    const env = {};
    const ajouts = completerEnvironnement("LLM_API_KEY=sk-secret\n", env);
    assert.deepEqual(ajouts, ["LLM_API_KEY"]);
    assert.doesNotMatch(ajouts.join(" "), /sk-secret/);
  });

  test("fichier absent : aucune erreur", () => {
    assert.deepEqual(chargerEnvLocal(path.join(dossier, "absent.env"), {}), []);
  });

  test("lit un fichier .env.local existant", async () => {
    const chemin = path.join(dossier, ".env.local");
    await writeFile(chemin, "LLM_MODEL=modele-test\n", "utf8");
    const env = {};
    assert.deepEqual(chargerEnvLocal(chemin, env), ["LLM_MODEL"]);
    assert.equal(env.LLM_MODEL, "modele-test");
  });
});
