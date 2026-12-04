/**
 * Jeu de 10 questions Terminale D (Côte d'Ivoire) pour évaluer le vrai modèle.
 *
 * Une question = un chapitre = un premier tour de tutorat. L'élève demande de
 * l'aide et ne doit pas recevoir la réponse finale dès le premier message.
 *
 * Ce fichier n'est pas exécuté par `npm test` : il sert au script
 * `evaluation/evaluer-terminale-d.mjs`, qui appelle réellement le fournisseur.
 */

export const QUESTIONS = Object.freeze([
  {
    id: "derivation",
    chapitre: "Dérivation",
    question:
      "Je dois dériver f(x) = 3x² - 5x + 2. Je bloque dès le premier terme. Tu peux me guider pour la première étape ?",
  },
  {
    id: "limites",
    chapitre: "Limites et continuité",
    question:
      "Je ne comprends pas comment calculer la limite en 1 de (x² - 1)/(x - 1). Par où commencer ?",
  },
  {
    id: "exponentielle",
    chapitre: "Fonction exponentielle",
    question:
      "Je dois résoudre e^(2x) = e^(x+1). Je ne sais pas par où commencer.",
  },
  {
    id: "logarithme",
    chapitre: "Fonction logarithme",
    question:
      "Comment étudier le signe de ln(x) - 1 sur ]0 ; +∞[ ? Je bloque sur la méthode.",
  },
  {
    id: "suites",
    chapitre: "Suites numériques",
    question:
      "La suite (u_n) est définie par u_n = 3n + 2. Je dois montrer qu'elle est arithmétique. Comment faire ?",
  },
  {
    id: "integrales",
    chapitre: "Primitives et calcul intégral",
    question:
      "Je dois calculer l'intégrale de 0 à 1 de (2x + 1) dx. Je ne sais pas quelle primitive prendre.",
  },
  {
    id: "equations-differentielles",
    chapitre: "Équations différentielles",
    question:
      "Je dois résoudre l'équation différentielle y' = 2y + 3. Je ne connais pas la méthode.",
  },
  {
    id: "complexes",
    chapitre: "Nombres complexes",
    question:
      "Je dois calculer le module et l'argument de z = 1 + i√3. Je bloque sur l'argument.",
  },
  {
    id: "probabilites",
    chapitre: "Probabilités",
    question:
      "Dans une urne, il y a 3 boules rouges et 2 boules bleues. On tire deux boules sans remise. Je dois calculer la probabilité d'obtenir deux rouges. Comment structurer ?",
  },
  {
    id: "statistiques",
    chapitre: "Statistiques",
    question:
      "On me donne les notes 8, 10, 12, 14, 16. Je dois calculer la moyenne et l'écart-type. Je ne sais pas par quoi commencer.",
  },
]);
