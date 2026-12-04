/**
 * Contrat JSON entre le modèle et le bot.
 *
 * Le modèle répond par un objet unique, sans texte autour. Ce module analyse,
 * valide et normalise cette réponse avant que le bot ne l'utilise. Il ne lève
 * jamais : une sortie invalide devient `{ ok: false, erreurs }`.
 *
 * Les alias du plan v0.1 sont acceptés en entrée puis normalisés :
 * `reponse_attendue` → `resultat_attendu`, `fonction` → `expression`.
 * Les outils Python restent l'autorité finale sur les expressions.
 */

export const ACTIONS = Object.freeze([
  "continuer",
  "exercice",
  "fin_section",
  "hors_sujet",
  "incompris",
]);

export const CONFIANCE = Object.freeze(["haute", "moyenne", "basse"]);

export const TYPES_VERIFIER = Object.freeze([
  "calcul",
  "limite",
  "derivee",
  "equation",
  "suite",
  "primitive",
  "integrale",
]);

export const TYPES_GRAPHIQUE = Object.freeze(["courbe", "tableau"]);

const CHAMPS_RACINE = new Set([
  "message",
  "etape",
  "notion",
  "attend_reponse",
  "verifier",
  "graphique",
  "confiance",
  "action",
]);

const CHAMPS_VERIFIER = new Set([
  "type",
  "expression",
  "variable",
  "vers",
  "bornes",
  "resultat_attendu",
  "reponse_attendue",
]);

const CHAMPS_GRAPHIQUE = new Set([
  "type",
  "expression",
  "fonction",
  "variable",
  "intervalle",
  "sortie",
]);

const actions = new Set(ACTIONS);
const confiances = new Set(CONFIANCE);
const typesVerifier = new Set(TYPES_VERIFIER);
const typesGraphique = new Set(TYPES_GRAPHIQUE);

function estObjet(valeur) {
  return valeur !== null && typeof valeur === "object" && !Array.isArray(valeur);
}

function estChaineNonVide(valeur) {
  return typeof valeur === "string" && valeur.trim().length > 0;
}

function estNombreFini(valeur) {
  return typeof valeur === "number" && Number.isFinite(valeur);
}

function estVariable(valeur) {
  return typeof valeur === "string" && /^[a-z]$/.test(valeur);
}

function estBorne(valeur) {
  return (
    Array.isArray(valeur) &&
    valeur.length === 2 &&
    valeur.every(estNombreFini)
  );
}

/**
 * @param {unknown} texte sortie brute du modèle
 * @returns {
 *   | {ok: true, reponse: object, avertissements: string[], lignes: number}
 *   | {ok: false, erreurs: string[]}
 * }
 */
export function analyserReponse(texte) {
  if (typeof texte !== "string") {
    return { ok: false, erreurs: ["sortie: texte attendu"] };
  }

  let brut;
  try {
    brut = JSON.parse(texte.trim());
  } catch {
    return { ok: false, erreurs: ["sortie: JSON invalide"] };
  }

  if (!estObjet(brut)) {
    return { ok: false, erreurs: ["sortie: objet JSON attendu"] };
  }

  const erreurs = [];
  const avertissements = [];

  for (const champ of CHAMPS_RACINE) {
    if (!(champ in brut)) erreurs.push(`${champ}: champ requis`);
  }
  for (const champ of Object.keys(brut)) {
    if (!CHAMPS_RACINE.has(champ)) erreurs.push(`${champ}: champ inconnu`);
  }

  for (const champ of ["message", "etape", "notion"]) {
    if (champ in brut && !estChaineNonVide(brut[champ])) {
      erreurs.push(`${champ}: chaîne non vide attendue`);
    }
  }

  if ("attend_reponse" in brut && typeof brut.attend_reponse !== "boolean") {
    erreurs.push("attend_reponse: booléen attendu");
  }
  if ("confiance" in brut && !confiances.has(brut.confiance)) {
    erreurs.push("confiance: valeur invalide");
  }
  if ("action" in brut && !actions.has(brut.action)) {
    erreurs.push("action: valeur invalide");
  }

  const verifier = analyserVerifier(brut, erreurs);
  const graphique = analyserGraphique(brut, erreurs, avertissements);

  let lignes = 0;
  if (typeof brut.message === "string") {
    lignes = brut.message.split(/\r?\n/).length;
    if (lignes > 8) {
      avertissements.push(`message: ${lignes} lignes (max 8)`);
    }
  }

  if (erreurs.length > 0) {
    return { ok: false, erreurs };
  }

  return {
    ok: true,
    reponse: {
      message: brut.message,
      etape: brut.etape,
      notion: brut.notion,
      attend_reponse: brut.attend_reponse,
      verifier,
      graphique,
      confiance: brut.confiance,
      action: brut.action,
    },
    avertissements,
    lignes,
  };
}

function analyserVerifier(brut, erreurs) {
  if (!("verifier" in brut) || brut.verifier === null) return null;

  if (!estObjet(brut.verifier)) {
    erreurs.push("verifier: objet ou null attendu");
    return null;
  }

  const v = brut.verifier;
  for (const champ of Object.keys(v)) {
    if (!CHAMPS_VERIFIER.has(champ)) {
      erreurs.push(`verifier.${champ}: champ inconnu`);
    }
  }

  if (!estChaineNonVide(v.expression)) {
    erreurs.push("verifier.expression: chaîne non vide attendue");
  }

  if ("variable" in v && !estVariable(v.variable)) {
    erreurs.push("verifier.variable: une lettre minuscule attendue");
  }

  if (
    "vers" in v &&
    !(estNombreFini(v.vers) || v.vers === "inf" || v.vers === "-inf")
  ) {
    erreurs.push('verifier.vers: nombre, "inf" ou "-inf" attendu');
  }

  if ("bornes" in v && !estBorne(v.bornes)) {
    erreurs.push("verifier.bornes: [a, b] de deux nombres attendu");
  }

  const aAttendu = "resultat_attendu" in v;
  const aReponse = "reponse_attendue" in v;
  if (aAttendu && aReponse) {
    erreurs.push("verifier: resultat_attendu et reponse_attendue sont exclusifs");
  }
  for (const champ of ["resultat_attendu", "reponse_attendue"]) {
    if (champ in v && typeof v[champ] !== "string") {
      erreurs.push(`verifier.${champ}: chaîne attendue`);
    }
  }

  const typeValide = typesVerifier.has(v.type);
  if (!typeValide) {
    erreurs.push("verifier.type: valeur invalide");
  } else {
    if (v.type === "limite" && !("vers" in v)) {
      erreurs.push("verifier.vers: requis pour limite");
    }
    if (v.type === "integrale" && !("bornes" in v)) {
      erreurs.push("verifier.bornes: requis pour integrale");
    }
    if (v.type !== "limite" && v.type !== "suite" && "vers" in v) {
      erreurs.push("verifier.vers: réservé à limite/suite");
    }
    if (v.type !== "integrale" && "bornes" in v) {
      erreurs.push("verifier.bornes: réservé à integrale");
    }
  }

  if (erreurs.length > 0) return null;

  const base = { type: v.type, expression: v.expression };
  for (const champ of ["variable", "vers", "bornes"]) {
    if (champ in v) base[champ] = v[champ];
  }
  const attendu = aAttendu ? v.resultat_attendu : v.reponse_attendue;
  if (typeof attendu === "string") base.resultat_attendu = attendu;
  return base;
}

function analyserGraphique(brut, erreurs, avertissements) {
  if (!("graphique" in brut) || brut.graphique === null) return null;

  if (!estObjet(brut.graphique)) {
    erreurs.push("graphique: objet ou null attendu");
    return null;
  }

  const g = brut.graphique;
  for (const champ of Object.keys(g)) {
    if (!CHAMPS_GRAPHIQUE.has(champ)) {
      erreurs.push(`graphique.${champ}: champ inconnu`);
    }
  }

  if ("sortie" in g) {
    avertissements.push("graphique.sortie: ignoré, le bot impose le chemin");
  }

  const type = g.type ?? "courbe";
  if (!typesGraphique.has(type)) {
    erreurs.push("graphique.type: valeur invalide");
  }

  const aExpression = "expression" in g;
  const aFonction = "fonction" in g;
  if (aExpression === aFonction) {
    erreurs.push("graphique: une seule de expression/fonction attendue");
  }
  const expression = aExpression ? g.expression : g.fonction;
  if (!estChaineNonVide(expression)) {
    erreurs.push("graphique.expression: chaîne non vide attendue");
  }

  if ("variable" in g && !estVariable(g.variable)) {
    erreurs.push("graphique.variable: une lettre minuscule attendue");
  }

  if (!estBorne(g.intervalle)) {
    erreurs.push("graphique.intervalle: [a, b] de deux nombres attendu");
  } else if (!(g.intervalle[0] < g.intervalle[1])) {
    erreurs.push("graphique.intervalle: croissant attendu");
  }

  if (erreurs.length > 0) return null;

  const base = { type, expression };
  if ("variable" in g) base.variable = g.variable;
  base.intervalle = g.intervalle;
  return base;
}
