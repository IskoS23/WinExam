import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Confidentialité",
  description:
    "Quelles données WinExam enregistre, et ce qui n'est jamais envoyé au modèle.",
};

export default function PrivacyPage() {
  return (
    <div className="page">
      <section className="hero">
        <span className="badge">Confidentialité</span>
        <h1>Tes données</h1>
        <p>Ce que WinExam garde pour fonctionner, et ce qu’il ne garde pas.</p>
      </section>

      <section className="prose">
        <h2>Ce qui est enregistré</h2>
        <ul>
          <li>ton identifiant Telegram interne, pour retrouver ton suivi ;</li>
          <li>ton état pédagogique : chapitre, notion, étape et maîtrise ;</li>
          <li>tes résultats d’exercices, pour le bulletin indicatif ;</li>
          <li>ton quota de questions et les coûts agrégés par jour ;</li>
          <li>les signalements <code>erreur</code> que tu envoies.</li>
        </ul>

        <h2>Ce qui n’est jamais envoyé au modèle</h2>
        <p>
          Ton nom, ton pseudo et ton identifiant Telegram ne sont pas envoyés
          au modèle de langage. Le modèle travaille sur le contenu
          pédagogique, pas sur ton identité.
        </p>

        <h2>Les photos</h2>
        <p>
          Une photo d’exercice est téléchargée, traitée pour comprendre
          l’énoncé, puis supprimée. Elle n’est pas conservée comme image.
        </p>

        <h2>Suppression</h2>
        <p>
          Tu peux demander la suppression de tes données. WinExam ne collecte
          que ce qui est nécessaire au service.
        </p>

        <p className="note">
          Ce texte décrit le prototype. Il pourra évoluer avec le projet.
        </p>

        <p className="muted">
          Retour à <Link href="/support">l’aide</Link>.
        </p>
      </section>
    </div>
  );
}
