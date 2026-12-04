/**
 * Adaptateur « OpenAI-compatible » pour appeler un modèle.
 *
 * Aucun fournisseur n'est imposé : l'URL, la clé et le modèle viennent de
 * l'environnement (`LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`). Cela couvre les
 * API qui exposent `POST {base}/chat/completions` (Groq, OpenRouter, Gemini en
 * mode compatibilité, Mistral, etc.). Pour une API native différente, remplacer
 * ce fichier suffit : le reste du bot ne connaît que `appelerModele`.
 *
 * Aucune dépendance : `fetch` est natif. La clé n'apparaît jamais dans une
 * erreur ni dans un journal.
 */

const DELAI_DEFAUT_MS = 60_000;

function nettoyer(detail, secret) {
  if (!secret) return detail;
  return detail.split(secret).join("***");
}

/**
 * Détecte un dépassement de limite sans jamais examiner la clé API.
 * Accepte une Error (`code` ou `message`) ou le résultat de `obtenirReponse`
 * (`detail`).
 *
 * @param {unknown} erreur
 * @returns {boolean}
 */
export function estLimiteAtteinte(erreur) {
  if (!erreur) return false;
  if (typeof erreur === "object" && erreur.code === "limite_atteinte") {
    return true;
  }
  const texte =
    typeof erreur === "string"
      ? erreur
      : erreur.message ?? erreur.detail ?? "";
  return /HTTP\s+429|limite_atteinte/.test(String(texte));
}

/**
 * @param {object} [options]
 * @param {string} [options.baseUrl] défaut `LLM_BASE_URL`
 * @param {string} [options.apiKey] défaut `LLM_API_KEY`
 * @param {string} [options.modele] défaut `LLM_MODEL`
 * @param {typeof fetch} [options.fetchImpl] injectable en test
 * @param {number} [options.delai] délai par appel, défaut 60 s
 * @param {boolean} [options.jsonMode] demander `response_format: json_object`
 * @param {number} [options.temperature]
 * @param {number} [options.maxTokens]
 * @returns {(messages: Array<{role: string, content: string}>, options?: object)
 *   => Promise<{texte: string, usage: object|null}>}
 */
export function creerAppelModele(options = {}) {
  const {
    baseUrl,
    apiKey,
    modele,
    fetchImpl = fetch,
    delai = DELAI_DEFAUT_MS,
    jsonMode = process.env.LLM_JSON_MODE === "1",
    temperature,
    maxTokens,
  } = options;

  return async function appelerModele(messages, optionsAppel = {}) {
    const url = (optionsAppel.baseUrl ?? baseUrl ?? process.env.LLM_BASE_URL ?? "")
      .trim()
      .replace(/\/+$/, "");
    const cle = optionsAppel.apiKey ?? apiKey ?? process.env.LLM_API_KEY ?? "";
    const nom = optionsAppel.modele ?? modele ?? process.env.LLM_MODEL ?? "";

    if (!url || !cle || !nom) {
      throw new Error(
        "configuration LLM incomplète (LLM_BASE_URL, LLM_API_KEY, LLM_MODEL)",
      );
    }
    if (!Array.isArray(messages) || messages.length === 0) {
      throw new Error("messages requis");
    }

    const corps = { model: nom, messages };
    const temp = optionsAppel.temperature ?? temperature;
    if (temp !== undefined) corps.temperature = temp;
    const max = optionsAppel.maxTokens ?? maxTokens;
    if (max !== undefined) corps.max_tokens = max;
    if (optionsAppel.jsonMode ?? jsonMode) {
      corps.response_format = { type: "json_object" };
    }

    const controleur = new AbortController();
    const minuteur = setTimeout(
      () => controleur.abort(),
      optionsAppel.delai ?? delai,
    );

    let reponse;
    try {
      reponse = await fetchImpl(`${url}/chat/completions`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${cle}`,
        },
        body: JSON.stringify(corps),
        signal: controleur.signal,
      });
    } catch (erreur) {
      if (controleur.signal.aborted) {
        throw new Error("délai du modèle dépassé");
      }
      throw erreur;
    } finally {
      clearTimeout(minuteur);
    }

    if (!reponse.ok) {
      let detail = "";
      try {
        detail = await reponse.text();
      } catch {
        // Corps illisible : le statut suffit.
      }
      detail = nettoyer(String(detail).slice(0, 300), cle);
      const erreur = new Error(
        `modèle HTTP ${reponse.status}${detail ? `: ${detail}` : ""}`,
      );
      if (reponse.status === 429) erreur.code = "limite_atteinte";
      throw erreur;
    }

    let donnees;
    try {
      donnees = await reponse.json();
    } catch {
      throw new Error("réponse du modèle illisible");
    }

    const texte = donnees?.choices?.[0]?.message?.content;
    if (typeof texte !== "string") {
      throw new Error("réponse du modèle sans texte");
    }

    return { texte, usage: donnees.usage ?? null };
  };
}
