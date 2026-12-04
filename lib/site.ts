const configuredBotUrl = process.env.NEXT_PUBLIC_TELEGRAM_BOT_URL?.trim() ?? "";

function getTelegramBotUrl(value: string): string {
  if (!value) return "";

  try {
    const url = new URL(value);
    const isTelegramHost =
      url.protocol === "https:" &&
      (url.hostname === "t.me" || url.hostname === "telegram.me") &&
      url.pathname.length > 1;

    return isTelegramHost ? url.toString() : "";
  } catch {
    return "";
  }
}

export const site = {
  tagline:
    "Un tuteur de mathématiques qui t'aide à comprendre, étape par étape.",
  botUrl: getTelegramBotUrl(configuredBotUrl),
};
