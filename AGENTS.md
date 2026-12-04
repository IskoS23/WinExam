# AGENTS.md — WinExam

Tuteur Telegram de maths (Terminale D, Côte d'Ivoire) : guider l'élève étape par étape, vérifier les calculs, ne jamais donner la réponse à recopier.

## État réel
- Pas encore de dépôt Git, de CI ni de `opencode.json`. Site Next.js à la racine, bot Node dans `bot/`, maths Python/SymPy dans `tools/`.
- `bot/evaluation/` contient un jeu de 10 questions Terminale D (une par chapitre) et un script d'évaluation réelle, lancé hors `npm test`.
- `bot/src/index.mjs` répond à `/start` et, pour les autres messages texte, appelle le LLM via `echanges.js` / `reponse.js` (fournisseur OpenAI-compatible, JSON validé, mémoire en RAM, message limité). `reponse.js` branche `tuteur.js` : `verifier` et `graphique` sont réellement appelés, un calcul non confirmé ou une confiance basse remplace le message, le PNG est envoyé puis supprimé. Aucun client Supabase n'existe.
- Les deux PDF à la racine sont les specs. Priorité : décision explicite récente > plan v0.1 > cahier des charges. En cas de conflit ou de choix ouvert, signaler sans trancher. Le plan écrit encore `2x` et `reponse_attendue` : les outils imposent `*` explicite et acceptent les deux noms de champ.

## Commandes vérifiées
- Installation : `npm install` puis `python -m pip install -r tools/requirements.txt` (Node ≥ 20.9, `sympy==1.14.0`).
- **Ne pas supprimer `.npmrc`** : `bin-links=false` contourne un refus de liens symboliques Android. Conséquence : `npm run dev/build/start` échoue avec `next: not found`. Utiliser les binaires directement :
  - `node node_modules/next/dist/bin/next dev --webpack`
  - `node node_modules/next/dist/bin/next build --webpack`
  - `node node_modules/next/dist/bin/next start`
  - typecheck : `node node_modules/typescript/bin/tsc --noEmit`
- Bot : `npm run bot` (charge la racine `.env`, puis `bot/src/environnement.js` complète les variables absentes ou vides depuis `.env.local` ; `node` n'a pas besoin de `node_modules/.bin`).
- Évaluation réelle : `npm run eval:maths` (10 questions Terminale D, un premier tour chacune, appels LLM réels, hors `npm test`).
- Tests maths : `python3 -m unittest discover -s tools -p 'test_*.py' -v` (62 tests). Fichier seul : `python3 tools/test_verifier.py`.
- Tests bot : `cd bot && npm test` (99 tests, SymPy requis). Fichier seul : `cd bot && node --test test/tuteur.test.js`.
- Pas de linter, pas de test web, pas de `npm test` à la racine.

## Architecture et contrats
- Node orchestre, Python calcule. `tools/worker.py` garde SymPy chargé (NDJSON) ; `bot/src/python.js` l'utilise avec repli sur le script direct. Ne pas ajouter de service ni de dépendance pour cela.
- Mémoire : `bot/src/memoire.js` garde les derniers messages échangés par conversation, en RAM uniquement (12 messages, 1 200 caractères, 500 conversations). Elle ne stocke jamais le JSON brut du modèle ni les résultats d'outils, et `/start` la remet à zéro.
- Le bot Telegram utilise `grammy` (dépendance racine) pour l'API Bot ; le fournisseur LLM reste appelé avec `fetch` natif via `LLM_BASE_URL` / `LLM_API_KEY` / `LLM_MODEL`.
- `bot/src/environnement.js` complète les variables absentes ou vides depuis `.env.local`, sans écraser `.env` ni journaliser les valeurs.
- Contrats : `tools/contrat-verifier.md`, `tools/contrat-graphique.md`. Toute évolution doit être synchronisée entre le prompt (`bot/prompt/system.fr.md`, v0.3), le bot et les tests.
- Expressions : `*` explicite obligatoire (`2*x`, jamais `2x`), `^`/`**`, fonctions `sqrt abs exp ln log sin cos tan`, constantes `pi`/`e`. Un résultat passé à `verifier` n'est certain que si le statut est `calcule` ou `confirme` ; `infirme`, `indetermine` et `erreur_entree` ne le sont pas. Ne jamais afficher un `resultat` SymPy brut.
- `graph.js` impose le chemin du PNG, ignore le champ `sortie` du modèle et vérifie la signature ; l'appelant envoie puis supprime l'image.
- Le JSON du modèle est strict : champs obligatoires, message ≤ 8 lignes, `verifier`/`graphique` à `null` si inutiles, `confiance` ∈ haute/moyenne/basse, `action` ∈ continuer/exercice/fin_section/hors_sujet/incompris. Le message hors-sujet est exactement celui du prompt.
- Méthodes : programme ivoirien de Terminale D. Si aucune méthode de la bibliothèque ne correspond, le dire au lieu d'en inventer une.

## Produit, données, sécurité
- Messages Telegram : tutoiement, français simple, une idée, 8 lignes maximum, notations texte (`x²`, `√`, `∞`), jamais de LaTeX. Pas de résultat final avant le raisonnement ; après 2 blocages sur la même étape, expliquer l'étape. Jamais de promesse de note ou de réussite.
- Base : seul schéma `init_schema.sql` (v0.1), pas de `supabase/migrations/`. Ne pas le réécrire ni le déplacer ; nouvelle migration pour toute évolution ; annoncer avant `db push`. RLS activée sur toutes les tables, aucune politique : clé serveur uniquement.
- Aucun identifiant élève (nom, pseudo, `telegram_id`) envoyé au modèle ni écrit dans les journaux, tests ou captures. Photos d'exercices : traiter puis supprimer. Ne jamais exécuter de code arbitraire.
- 5 questions gratuites/jour et diagnostic de 5 : la définition de « question » et le traitement du diagnostic par le quota ne sont pas figés ; demander avant d'implémenter. Budget de départ 0 FCFA : aucune dépendance, service ou paiement sans validation.
- Fournisseur LLM ouvert (`LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`) ; les valeurs réelles restent dans `.env` / `.env.local`, gitignorés, jamais dans le dépôt ni le frontend. Ces variables sont documentées dans les deux `.env.example`.

## Méthode
- Une étape = un objectif = un prompt = une vérification. Annoncer les fichiers concernés avant modification et ne pas mélanger les phases.
- Compilation et tests ne suffisent pas : rejouer le parcours réel (10 exercices par chapitre prévus après chaque changement de prompt ou de modèle).
- Compte rendu : objectif, fichiers modifiés, ce qui fonctionne, vérifications et résultats, blocages ou décisions nécessaires, prochaine étape **proposée, non exécutée**. Attendre validation avant de continuer.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
