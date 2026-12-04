# WinExam

Projet de tuteur de mathématiques pour les élèves de Terminale D.

## Prérequis

- Node.js 20.9 ou plus récent
- npm
- Python 3 et pip

## Installation

```bash
npm install
python -m pip install -r tools/requirements.txt
```

Copie `.env.example` vers `.env`, puis renseigne le lien Telegram public, le token secret obtenu avec `@BotFather` et les variables du fournisseur LLM. Le bot complète ensuite les variables vides depuis `.env.local` s'il existe.

```bash
cp .env.example .env
```

Ne partage jamais `.env` et ne le pousse jamais sur GitHub.

## Lancer le site

Le `.npmrc` du dépôt désactive les liens symboliques pour le stockage Android. Les scripts `npm run dev` / `build` / `start` ne trouvent donc pas `next` : utilise le binaire installé.

```bash
node node_modules/next/dist/bin/next dev --webpack
```

## Lancer le bot Telegram

```bash
npm run bot
```

Le bot utilise le long polling Telegram. `/start` affiche le message de bienvenue et remet la mémoire à zéro. Les autres messages texte sont envoyés au modèle compatible OpenAI configuré par `LLM_BASE_URL`, `LLM_API_KEY` et `LLM_MODEL`, avec les derniers échanges conservés en RAM. La réponse JSON est validée ; les outils Python de vérification et de tracé sont appelés, et un calcul non confirmé ou une confiance basse n'est jamais présenté comme certain.

Supabase et le quota ne sont pas encore connectés. Voir `bot/README.md`.

## Évaluation réelle sur 10 questions

```bash
npm run eval:maths
```

Le jeu couvre 10 chapitres de Terminale D (une question par chapitre) et appelle réellement le modèle et les outils Python. Il est distinct de `npm test`.

## Tests

Tests des outils mathématiques :

```bash
python3 -m unittest discover -s tools -p 'test_*.py' -v
```

Tests du bot :

```bash
cd bot && npm test
```
