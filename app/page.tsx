import Link from "next/link";
import { site } from "@/lib/site";

function BotCta() {
  if (site.botUrl) {
    return (
      <a
        className="button"
        href={site.botUrl}
        target="_blank"
        rel="noopener noreferrer"
      >
        Ouvrir le bot sur Telegram
      </a>
    );
  }

  return (
    <span className="button button--disabled" aria-disabled="true">
      Bot bientôt disponible
    </span>
  );
}

export default function HomePage() {
  return (
    <div className="page">
      <section className="hero hero--home">
        <div className="hero__copy">
          <span className="badge">Terminale D · Côte d’Ivoire</span>
          <h1>
            Réviser les maths <span className="mark">sans recopier</span> de
            réponse.
          </h1>
          <p className="hero__lead">
            {site.tagline} Pas de corrigé tout fait : tu cherches, tu proposes,
            tu comprends.
          </p>
          <div className="hero-actions">
            <BotCta />
            <Link className="button button--secondary" href="/support">
              Comment ça marche
            </Link>
          </div>
          <ul className="hero__proof">
            <li>5 questions gratuites par jour</li>
            <li>Calculs vérifiés</li>
            <li>Réponses guidées</li>
          </ul>
        </div>

        <div className="hero__visual">
          <div className="hero__note" aria-hidden="true">
            <span className="hero__note-title">Objectif du jour</span>
            <strong>Dérivées</strong>
            <span>Terminale D · chapitre 4</span>
          </div>

          <div className="chat-card">
            <div className="chat-card__head">
              <span className="chat-card__avatar" aria-hidden="true">
                W
              </span>
              <div>
                <strong>WinExam</strong>
                <span>tuteur de maths</span>
              </div>
              <span className="chat-card__status">en ligne</span>
            </div>
            <div className="chat-card__body" aria-hidden="true">
              <p className="bubble bubble--student">
                Je bloque sur f(x) = x³ − 3x.
              </p>
              <p className="bubble bubble--bot">
                D’accord. On commence par la dérivée : que donne le terme x³ ?
              </p>
              <p className="bubble bubble--student">3x² ?</p>
              <p className="bubble bubble--bot">
                Exact. Et pour −3x, quelle est la dérivée ?
              </p>
              <span className="chat-card__check">✓ calcul vérifié</span>
            </div>
          </div>

          <span className="hero__chip hero__chip--1" aria-hidden="true">
            f′(x)
          </span>
          <span className="hero__chip hero__chip--2" aria-hidden="true">
            Δ
          </span>
          <span className="hero__chip hero__chip--3" aria-hidden="true">
            lim
          </span>
        </div>
      </section>

      <section aria-labelledby="methode">
        <div className="section-head">
          <span className="eyebrow">La méthode</span>
          <h2 className="section-title" id="methode">
            Trois étapes, jamais le corrigé d’un coup.
          </h2>
          <p>Le tuteur avance avec toi et attend ta proposition avant de continuer.</p>
        </div>
        <div className="grid grid--3">
          <article className="card step">
            <span className="step__num">01</span>
            <h3>Pose ta question</h3>
            <p>
              Écris ton exercice ou envoie une photo. Le tuteur part de ce que
              tu sais déjà.
            </p>
          </article>
          <article className="card step">
            <span className="step__num">02</span>
            <h3>Avance étape par étape</h3>
            <p>
              Une question à la fois, avec des indices. Tu cherches, tu
              proposes, tu comprends.
            </p>
          </article>
          <article className="card step">
            <span className="step__num">03</span>
            <h3>Vérifie avec un exercice</h3>
            <p>
              Les calculs importants sont vérifiés, puis un exercice similaire
              consolide la méthode.
            </p>
          </article>
        </div>
      </section>

      <section className="panel" aria-labelledby="cadre">
        <div>
          <span className="eyebrow">Le cadre</span>
          <h2 id="cadre">Un accompagnement honnête, pas une machine à corrigés.</h2>
          <p>
            WinExam est un tuteur de poche pour la Terminale D. Il t’aide à
            construire la démarche, à repérer une erreur et à refaire seul — sans
            jamais promettre une note.
          </p>
          <p className="note">
            <strong>À savoir :</strong> le diagnostic et le bulletin sont
            indicatifs. Ils ne remplacent pas une évaluation officielle.
          </p>
        </div>
        <ul className="checklist">
          <li>Tu cherches avant de recevoir la méthode.</li>
          <li>Chaque calcul important passe par une vérification.</li>
          <li>Les photos d’exercices sont supprimées après traitement.</li>
          <li>Ton identité Telegram n’est jamais envoyée au modèle.</li>
        </ul>
      </section>

      <section className="stats" aria-label="WinExam en quelques chiffres">
        <div className="stat">
          <strong>5</strong>
          <span>questions gratuites par jour</span>
        </div>
        <div className="stat">
          <strong>1</strong>
          <span>étape à la fois, sans réponse toute faite</span>
        </div>
        <div className="stat">
          <strong>0</strong>
          <span>corrigé à recopier</span>
        </div>
      </section>

      <section className="cta-band">
        <div>
          <h2>Ta première question t’attend.</h2>
          <p>Ouvre Telegram et envoie /start pour commencer.</p>
        </div>
        <BotCta />
      </section>
    </div>
  );
}
