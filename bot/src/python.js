/**
 * Transport commun vers les outils Python (`tools/`).
 *
 * Deux chemins :
 *  - un **worker réutilisé** (`tools/worker.py`, NDJSON) : SymPy reste chargé,
 *    une demande coûte ~0,3 s au lieu de 2 à 4 s ;
 *  - un **appel direct** (`python3 tools/verifier.py`) en repli, et pour les
 *    tests qui imposent un script factice.
 *
 * Dans les deux cas : JSON sur stdin, JSON sur stdout, `shell: false`, aucune
 * donnée passée en argument de commande. L'adaptateur ne lève jamais : toute
 * panne devient `{ statut: "indetermine", detail }`.
 */

import { spawn } from "node:child_process";
import { access } from "node:fs/promises";
import { once } from "node:events";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ICI = path.dirname(fileURLToPath(import.meta.url));

/** Dossier `tools/` du dépôt, surchargeable en test. */
export const DOSSIER_OUTILS = path.resolve(ICI, "..", "..", "tools");

/** Délai du bot, plus large que les 5 s internes de l'outil Python. */
export const DELAI_DEFAUT_MS = 10_000;

const TAILLE_MAX_SORTIE = 1_000_000;
const NOM_WORKER = path.join(DOSSIER_OUTILS, "worker.py");

function indetermine(detail) {
  return { statut: "indetermine", detail };
}

function environnement() {
  return {
    ...process.env,
    PYTHONIOENCODING: "utf-8",
    PYTHONDONTWRITEBYTECODE: "1",
  };
}

function interpréteur(options = {}) {
  return options.python ?? process.env.PYTHON ?? "python3";
}

// --------------------------------------------------------------------------
// Appel direct (repli, tests)
// --------------------------------------------------------------------------

/**
 * Lance un interpréteur pour une seule demande.
 *
 * @param {string} chemin script complet
 * @param {unknown} entree objet JSON
 * @param {object} options voir `appelerPython`
 * @returns {Promise<{statut: string, [cle: string]: unknown}>}
 */
async function appelDirect(chemin, entree, options = {}) {
  const delai = options.delai ?? DELAI_DEFAUT_MS;

  return new Promise((resolve) => {
    let termine = false;
    let minuteur;

    const finir = (verdict) => {
      if (termine) return;
      termine = true;
      clearTimeout(minuteur);
      resolve(verdict);
    };

    let enfant;
    try {
      enfant = spawn(interpréteur(options), [chemin], {
        shell: false,
        windowsHide: true,
        stdio: ["pipe", "pipe", "pipe"],
        env: environnement(),
      });
    } catch {
      return finir(indetermine("outil indisponible"));
    }

    minuteur = setTimeout(() => {
      enfant.kill("SIGKILL");
      finir(indetermine("délai dépassé"));
    }, delai);

    let sortie = "";
    enfant.stdout.setEncoding("utf8");
    enfant.stdout.on("data", (bloc) => {
      sortie += bloc;
      if (sortie.length > TAILLE_MAX_SORTIE) {
        enfant.kill("SIGKILL");
        finir(indetermine("sortie trop volumineuse"));
      }
    });

    // stderr est vidé sans être conservé : aucune trace interne dans le bot.
    enfant.stderr.resume();

    enfant.on("error", () => finir(indetermine("outil indisponible")));

    enfant.on("close", (code) => {
      if (termine) return;
      if (code !== 0) return finir(indetermine("outil indisponible"));
      let verdict;
      try {
        verdict = JSON.parse(sortie);
      } catch {
        return finir(indetermine("sortie illisible"));
      }
      if (
        verdict === null ||
        typeof verdict !== "object" ||
        typeof verdict.statut !== "string"
      ) {
        return finir(indetermine("sortie illisible"));
      }
      finir(verdict);
    });

    enfant.stdin.on("error", () => {});
    enfant.stdin.end(JSON.stringify(entree));
  });
}

// --------------------------------------------------------------------------
// Worker réutilisé
// --------------------------------------------------------------------------

class Travailleur {
  constructor(options) {
    this.options = options;
    this.enfant = null;
    this.tampon = "";
    this.attente = null;
    this.file = Promise.resolve();
  }

  /** Sérialise les demandes : un seul échange en vol à la fois. */
  demander(message, delai) {
    const execution = this.file.then(() => this.#echanger(message, delai));
    this.file = execution.then(
      () => undefined,
      () => undefined,
    );
    return execution;
  }

  #demarrer() {
    if (this.enfant && this.enfant.exitCode === null) return;
    this.tampon = "";
    const enfant = spawn(interpréteur(this.options), [NOM_WORKER], {
      shell: false,
      windowsHide: true,
      stdio: ["pipe", "pipe", "pipe"],
      env: environnement(),
    });
    this.enfant = enfant;
    enfant.stdout.setEncoding("utf8");
    enfant.stdout.on("data", (bloc) => this.#recevoir(bloc));
    enfant.stderr.resume();
    enfant.on("error", () => this.#perdre(enfant));
    enfant.on("exit", () => this.#perdre(enfant));
    enfant.stdin.on("error", () => {});
  }

  /** Le worker est mort : la demande en cours échoue, la suivante le relance. */
  #perdre(enfant) {
    if (this.enfant !== enfant) return;
    this.enfant = null;
    this.tampon = "";
    const attente = this.attente;
    this.attente = null;
    if (attente) attente.rejeter(new Error("worker arrêté"));
  }

  #recevoir(bloc) {
    this.tampon += bloc;
    if (this.tampon.length > TAILLE_MAX_SORTIE) {
      this.enfant?.kill("SIGKILL");
      return;
    }
    let index;
    while ((index = this.tampon.indexOf("\n")) >= 0) {
      const ligne = this.tampon.slice(0, index);
      this.tampon = this.tampon.slice(index + 1);
      this.#livrer(ligne);
    }
  }

  #livrer(ligne) {
    if (ligne.trim() === "") return;
    let verdict;
    try {
      verdict = JSON.parse(ligne);
    } catch {
      verdict = indetermine("sortie illisible");
    }
    const attente = this.attente;
    if (!attente) return;
    if (
      verdict === null ||
      typeof verdict !== "object" ||
      typeof verdict.statut !== "string"
    ) {
      verdict = indetermine("sortie illisible");
    }
    this.attente = null;
    clearTimeout(attente.minuteur);
    attente.resoudre(verdict);
  }

  #echanger(message, delai) {
    return new Promise((resolve, reject) => {
      this.#demarrer();
      const enfant = this.enfant;
      if (!enfant) return reject(new Error("worker indisponible"));

      this.attente = {
        resoudre: resolve,
        rejeter: reject,
        minuteur: setTimeout(() => {
          // Un calcul trop long tue le worker : la demande suivante repaie
          // l'import, mais le bot n'attend pas indéfiniment.
          this.attente = null;
          this.enfant?.kill("SIGKILL");
          resolve(indetermine("délai dépassé"));
        }, delai),
      };

      enfant.stdin.write(`${JSON.stringify(message)}\n`);
    });
  }
}

let instance = null;

function travailleur(options) {
  if (!instance) instance = new Travailleur(options);
  return instance;
}

/** Ferme le worker (tests, arrêt du bot). */
export async function fermerTravailleur() {
  if (!instance) return;
  const enfant = instance.enfant;
  instance = null;
  if (!enfant || enfant.exitCode !== null) return;
  enfant.stdin.end();
  enfant.kill("SIGTERM");
  await once(enfant, "exit");
}

// --------------------------------------------------------------------------
// API
// --------------------------------------------------------------------------

const OUTILS = {
  "verifier.py": "verifier",
  "graphique.py": "graphique",
};

/**
 * Lance un outil Python et renvoie son verdict JSON.
 *
 * @param {string} script nom du script dans `tools/`, par exemple `verifier.py`
 * @param {unknown} entree objet JSON envoyé sur stdin
 * @param {object} [options]
 * @param {string} [options.cheminScript] chemin complet : force l'appel direct
 * @param {string} [options.dossierOutils] autre dossier `tools/`
 * @param {string} [options.python] interpréteur, défaut `PYTHON` ou `python3`
 * @param {number} [options.delai] délai en millisecondes
 * @returns {Promise<{statut: string, [cle: string]: unknown}>}
 */
export async function appelerPython(script, entree, options = {}) {
  if (entree === null || typeof entree !== "object" || Array.isArray(entree)) {
    return indetermine("entrée invalide");
  }

  const chemin =
    options.cheminScript ??
    path.join(options.dossierOutils ?? DOSSIER_OUTILS, script);

  if (!options.cheminScript && OUTILS[script]) {
    try {
      return await travailleur(options).demander(
        { outil: OUTILS[script], entree },
        options.delai ?? DELAI_DEFAUT_MS,
      );
    } catch {
      // Worker impossible à démarrer ou mort : repli sur un appel direct.
    }
  }

  try {
    await access(chemin);
  } catch {
    return indetermine("outil indisponible");
  }
  return appelDirect(chemin, entree, options);
}
