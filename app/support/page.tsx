import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Aide",
  description: "Comment utiliser WinExam, le tuteur de maths sur Telegram.",
};

export default function SupportPage() {
  return (
    <div className="page">
      <section className="hero">
        <span className="badge">Aide</span>
        <h1>Utiliser WinExam</h1>
        <p>Quelques réponses rapides avant de commencer.</p>
      </section>

      <section className="faq">
        <details>
          <summary>Comment démarrer ?</summary>
          <p>
            Ouvre le bot sur Telegram et envoie <code>/start</code>. Tu peux
            ensuite écrire ta question ou envoyer la photo d’un exercice.
          </p>
        </details>

        <details>
          <summary>Combien de questions puis-je poser ?</summary>
          <p>
            Le quota est de 5 questions gratuites par jour. Un diagnostic
            initial de 5 questions aide à situer ton niveau.
          </p>
        </details>

        <details>
          <summary>Le bot a fait une erreur, que faire ?</summary>
          <p>
            Envoie le mot-clé <code>erreur</code> avec un message qui explique
            ce qui te semble faux. Le signalement est enregistré pour analyse.
          </p>
        </details>

        <details>
          <summary>Puis-je envoyer une photo ?</summary>
          <p>
            Oui, une photo d’exercice. Elle est traitée pour comprendre
            l’énoncé, puis supprimée.
          </p>
        </details>

        <details>
          <summary>Et si ma question est hors programme ?</summary>
          <p>
            Le tuteur répond : « Cette partie arrive bientôt. Patiente jusqu’à
            une mise à jour. » Il ne vaut mieux pas inventer une méthode.
          </p>
        </details>

        <details>
          <summary>Le bulletin est-il une note officielle ?</summary>
          <p>
            Non. Le diagnostic et le bulletin sont indicatifs. Ils servent à
            suivre ta progression, pas à remplacer une évaluation officielle.
          </p>
        </details>

        <details>
          <summary>Que devient mon exercice dans le chat ?</summary>
          <p>
            Le tuteur avance une étape à la fois et attend ta réponse. C’est
            normal qu’il ne donne pas tout le corrigé d’un coup.
          </p>
        </details>
      </section>

      <p className="muted">
        Besoin de détails sur les données ? Consulte la page{" "}
        <Link href="/confidentialite">Confidentialité</Link>.
      </p>
    </div>
  );
}
