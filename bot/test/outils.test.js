/**
 * Tests de l'adaptateur Node : transport, contrats, sécurité du chemin de sortie.
 *
 * Lancement : cd bot && npm test   (ou `node --test`)
 */

import assert from "node:assert/strict";
import { readFile, stat, writeFile, access, rm, mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, before, describe, test } from "node:test";

import { graphique, supprimerImage } from "../src/graph.js";
import { appelerPython, fermerTravailleur } from "../src/python.js";
import { verifier } from "../src/verify.js";

const SIGNATURE_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

let dossier;

before(async () => {
  dossier = await mkdtemp(path.join(os.tmpdir(), "winexam-test-"));
});

after(async () => {
  await fermerTravailleur();
  await rm(dossier, { recursive: true, force: true });
});

async function scriptFactice(nom, contenu) {
  const chemin = path.join(dossier, nom);
  await writeFile(chemin, contenu, "utf8");
  return chemin;
}

describe("worker réutilisé", () => {
  test("première demande lente, suivantes rapides", async () => {
    const debutFroid = Date.now();
    const froid = await verifier({
      type: "derivee",
      expression: "x^3",
      resultat_attendu: "3*x^2",
    });
    const dureeFroide = Date.now() - debutFroid;
    assert.equal(froid.statut, "confirme");

    const debutChaud = Date.now();
    const chaud = await verifier({
      type: "calcul",
      expression: "2+2",
      resultat_attendu: "4",
    });
    const dureeChaude = Date.now() - debutChaud;
    assert.equal(chaud.statut, "confirme");
    assert.ok(
      dureeChaude < 1500,
      `demande à chaud trop lente : ${dureeChaude} ms (froide ${dureeFroide} ms)`,
    );
  });

  test("redémarre après fermeture", async () => {
    await fermerTravailleur();
    const reponse = await verifier({ type: "calcul", expression: "3+4" });
    assert.deepEqual(reponse, { statut: "calcule", resultat: "7" });
  });
});

describe("verifier", () => {
  test("confirme une dérivée", async () => {
    const reponse = await verifier({
      type: "derivee",
      expression: "x^3",
      resultat_attendu: "3*x^2",
    });
    assert.deepEqual(reponse, { statut: "confirme", resultat: "3*x**2" });
  });

  test("accepte reponse_attendue du plan", async () => {
    const reponse = await verifier({
      type: "derivee",
      expression: "-3*x^2+2*x-3",
      reponse_attendue: "-6*x+2",
    });
    assert.equal(reponse.statut, "confirme");
  });

  test("refuse la multiplication implicite", async () => {
    const reponse = await verifier({ type: "derivee", expression: "2x" });
    assert.equal(reponse.statut, "erreur_entree");
    assert.match(reponse.detail, /\*/);
  });

  test("infirme un résultat faux", async () => {
    const reponse = await verifier({
      type: "equation",
      expression: "x^2=4",
      resultat_attendu: "2",
    });
    assert.deepEqual(reponse, {
      statut: "infirme",
      resultat: "-2 ; 2",
      propose: "2",
    });
  });

  test("entrée non-objet : indetermine, sans lancer Python", async () => {
    assert.equal((await verifier("2*x")).statut, "indetermine");
    assert.equal((await verifier(null)).statut, "indetermine");
    assert.equal((await verifier([])).statut, "indetermine");
  });
});

describe("graphique", () => {
  test("écrit un PNG valide dans le dossier temporaire", async () => {
    const reponse = await graphique({
      type: "courbe",
      expression: "x^2",
      intervalle: [-2, 2],
    });
    assert.equal(reponse.statut, "ok", JSON.stringify(reponse));
    assert.ok(reponse.fichier.startsWith(os.tmpdir()));
    const donnees = await readFile(reponse.fichier);
    assert.deepEqual(donnees.subarray(0, 8), SIGNATURE_PNG);
    assert.ok((await stat(reponse.fichier)).size > 5000);
    await supprimerImage(reponse);
  });

  test("ignore le chemin de sortie fourni par le modèle", async () => {
    const interdit = path.join(dossier, "interdit.png");
    const reponse = await graphique({
      type: "courbe",
      expression: "x",
      intervalle: [-1, 1],
      sortie: interdit,
    });
    assert.equal(reponse.statut, "ok", JSON.stringify(reponse));
    assert.notEqual(reponse.fichier, interdit);
    await assert.rejects(access(interdit));
    await supprimerImage(reponse);
  });

  test("tableau : variations exploitables et PNG supprimable", async () => {
    const reponse = await graphique({
      type: "tableau",
      expression: "1/x",
      intervalle: [-2, 2],
    });
    assert.equal(reponse.statut, "ok", JSON.stringify(reponse));
    const point = reponse.variations.points[1];
    assert.equal(point.x, "0");
    assert.equal(point.limite_gauche, "-∞");
    assert.equal(point.limite_droite, "∞");
    assert.equal(await supprimerImage(reponse), true);
    assert.equal(await supprimerImage(reponse), false);
  });

  test("échec de tracé : aucun fichier laissé", async () => {
    const fichier = path.join(dossier, "echec.png");
    const reponse = await graphique(
      { type: "courbe", expression: "sqrt(x)", intervalle: [-2, -0.5] },
      { sortie: fichier },
    );
    assert.equal(reponse.statut, "indetermine");
    await assert.rejects(access(fichier));
  });

  test("intégration : même expression vérifiée puis tracée", async () => {
    assert.equal(
      (await verifier({ type: "derivee", expression: "x^2", resultat_attendu: "2*x" }))
        .statut,
      "confirme",
    );
    const trace = await graphique({
      type: "courbe",
      expression: "x^2",
      intervalle: [-1, 1],
    });
    assert.equal(trace.statut, "ok");
    await supprimerImage(trace);
  });
});

describe("transport", () => {
  test("script introuvable : outil indisponible", async () => {
    const reponse = await appelerPython("verifier.py", {}, {
      cheminScript: path.join(dossier, "absent.py"),
    });
    assert.deepEqual(reponse, {
      statut: "indetermine",
      detail: "outil indisponible",
    });
  });

  test("sortie non JSON : sortie illisible", async () => {
    const chemin = await scriptFactice("bavard.py", 'print("pas du json")\n');
    const reponse = await appelerPython("x.py", {}, { cheminScript: chemin });
    assert.deepEqual(reponse, {
      statut: "indetermine",
      detail: "sortie illisible",
    });
  });

  test("code de sortie non nul : outil indisponible", async () => {
    const chemin = await scriptFactice("plante.py", "raise SystemExit(2)\n");
    const reponse = await appelerPython("x.py", {}, { cheminScript: chemin });
    assert.deepEqual(reponse, {
      statut: "indetermine",
      detail: "outil indisponible",
    });
  });

  test("délai dépassé : sous-processus tué", async () => {
    const chemin = await scriptFactice(
      "lent.py",
      "import time\ntime.sleep(10)\nprint('{}')\n",
    );
    const debut = Date.now();
    const reponse = await appelerPython("x.py", {}, {
      cheminScript: chemin,
      delai: 300,
    });
    assert.deepEqual(reponse, {
      statut: "indetermine",
      detail: "délai dépassé",
    });
    assert.ok(Date.now() - debut < 3000, "le délai doit couper court");
  });
});
