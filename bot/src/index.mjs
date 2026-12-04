import { Bot, InputFile } from "grammy";

import { creerGestionnaire } from "./echanges.js";
import { chargerEnvLocal } from "./environnement.js";
import { creerAppelModele } from "./fournisseur.js";

// `npm run bot` charge `.env`; on complète avec `.env.local` s'il y a des
// variables absentes ou vides (sans écraser une valeur déjà présente).
chargerEnvLocal();

const token = process.env.TELEGRAM_BOT_TOKEN?.trim();

if (!token) {
  console.error(
    "Configuration manquante : renseigne TELEGRAM_BOT_TOKEN dans .env ou .env.local."
  );
  process.exit(1);
}

if (
  !process.env.LLM_BASE_URL?.trim() ||
  !process.env.LLM_API_KEY?.trim() ||
  !process.env.LLM_MODEL?.trim()
) {
  console.error(
    "Configuration LLM incomplète : renseigne LLM_BASE_URL, LLM_API_KEY et LLM_MODEL."
  );
}

/** Empêche un secret d'apparaître dans un journal, même via une erreur brute. */
function nettoyer(detail) {
  let texte = detail instanceof Error ? detail.message : String(detail);
  for (const secret of [token, process.env.LLM_API_KEY?.trim()]) {
    if (secret) texte = texte.split(secret).join("***");
  }
  return texte;
}

function estTokenRefuse(error) {
  return error?.error_code === 401 || error?.error_code === 404;
}

const bot = new Bot(token);

const gererMessage = creerGestionnaire({
  appelerModele: creerAppelModele(),
  envoyer: (chatId, texte) => bot.api.sendMessage(chatId, texte),
  envoyerPhoto: (chatId, chemin) =>
    bot.api.sendPhoto(chatId, new InputFile(chemin)),
});

bot.on("message", (ctx) => gererMessage(ctx.message));

bot.catch(({ error }) => {
  if (error?.error_code === 401) {
    console.error("Token Telegram refusé (invalide ou révoqué).");
    return;
  }
  console.error(`Erreur bot Telegram : ${nettoyer(error)}`);
});

process.once("SIGINT", () => bot.stop());
process.once("SIGTERM", () => bot.stop());

console.log("WinExam Telegram : démarrage du polling.");

bot.start().catch((error) => {
  console.error(
    estTokenRefuse(error)
      ? "Token Telegram refusé (invalide ou révoqué)."
      : `Arrêt du bot : ${nettoyer(error)}`,
  );
  process.exitCode = 1;
});
