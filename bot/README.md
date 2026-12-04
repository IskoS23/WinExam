# Bot Telegram WinExam — connexion LLM

Le bot utilise **grammY** pour l'API Bot Telegram (long polling). Le fournisseur
de modèle reste ouvert et utilise `fetch` natif de Node.js via `fournisseur.js`.

## Installation

À la racine du projet :

```bash
npm install
```

`grammy` est déclaré dans les dépendances de la racine.

## Configuration

Toujours à la racine, copie `.env.example` vers `.env`, puis renseigne :

- `TELEGRAM_BOT_TOKEN` : token secret obtenu auprès de `@BotFather`.
- `NEXT_PUBLIC_TELEGRAM_BOT_URL` : lien public du site, obligatoirement en `https://` (par exemple `https://t.me/WinExam_CI_bot`).
- `LLM_BASE_URL` : racine de l'API, par exemple `https://api.groq.com/openai/v1`.
- `LLM_API_KEY` : clé secrète du fournisseur.
- `LLM_MODEL` : nom du modèle.
- `LLM_JSON_MODE` : `1` si le fournisseur accepte `response_format=json_object`.

`npm run bot` charge `.env`, puis complète les variables absentes ou vides depuis `.env.local` (les valeurs déjà présentes dans `.env` ne sont pas écrasées).

Ne partage jamais les secrets et ne commite jamais `.env` : il est ignoré par `.gitignore`.

## Démarrage

Depuis la racine du projet :

```bash
npm run bot
```

Le bot utilise le long polling Telegram (`getUpdates`). Ne configure pas de webhook
en même temps. Si un webhook a déjà été activé, il faut le supprimer avant d'utiliser
ce mode.

## Comportement actuel

- `/start` (ou `/start@NomDuBot`) : envoie le message de bienvenue et remet la
  mémoire de la conversation à zéro.
- Message texte : envoyé au modèle via `src/reponse.js`, avec les derniers
  messages échangés (mémoire en RAM, bornée). La réponse JSON est validée par
  `src/contrat.js` ; seul le champ `message` est transmis à l'élève, après
  limitation à 8 lignes et 4 000 caractères.
- Outils Python : si le modèle remplit `verifier`, `tools/verifier.py` est
  appelé ; si le statut n'est ni `calcule` ni `confirme`, le message est remplacé
  par « Résultat non vérifié » et aucun résultat douteux n'est présenté comme
  certain. Si le modèle remplit `graphique`, le PNG est envoyé puis supprimé.
- Message non textuel : invite à écrire la question en texte.
- Requêtes trop rapprochées : un court délai est demandé à l'élève.
- Erreurs réseau, JSON invalide, HTTP 429 et configuration absente : message
  générique, sans clé API ni détail technique.
- Supabase et le quota ne sont pas encore branchés sur ce flux.

## Erreurs et sécurité

- Token absent : le bot s'arrête avec un message explicite.
- Erreurs Telegram ou erreurs inattendues : le journal est nettoyé, le token
  n'apparaît jamais, même dans un message d'erreur brut.
- `SIGINT` / `SIGTERM` : arrêt propre du polling.

## Tests

```bash
cd bot && npm test
```

Les tests couvrent `/start`, la mise en forme des messages, le tour LLM, le
contrat JSON et les erreurs visibles par l'élève.

## Évaluation réelle sur 10 questions

Le jeu de 10 questions Terminale D est dans
`bot/evaluation/questions-terminale-d.mjs`. Pour l'exécuter avec le vrai modèle
et les vrais outils Python, depuis la racine :

```bash
npm run eval:maths
```

ou :

```bash
node --env-file-if-exists=.env bot/evaluation/evaluer-terminale-d.mjs
```

Ce script n'est pas lancé par `npm test` : il effectue de vrais appels réseau.
Il affiche pour chaque question le message, la vérification éventuelle et un
bilan (réussies, certaines, messages au-delà de 8 lignes, échecs).
