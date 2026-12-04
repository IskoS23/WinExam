import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Link from "next/link";

import { Background } from "./background";
import "./globals.css";

const fraunces = localFont({
  src: "./fonts/fraunces-latin.woff2",
  variable: "--font-display",
  weight: "400 700",
  style: "normal",
  display: "swap",
});

const manrope = localFont({
  src: "./fonts/manrope-latin.woff2",
  variable: "--font-body",
  weight: "400 800",
  style: "normal",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "WinExam", template: "%s · WinExam" },
  description:
    "Tuteur de révision en mathématiques pour la Terminale D (Côte d'Ivoire), sur Telegram.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbf7f0" },
    { media: "(prefers-color-scheme: dark)", color: "#12100d" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr" className={`${fraunces.variable} ${manrope.variable}`}>
      <body>
        <a className="skip-link" href="#contenu">
          Aller au contenu
        </a>
        <Background />
        <header className="site-header">
          <Link className="brand" href="/">
            <span className="brand__mark" aria-hidden="true">
              W
            </span>
            <span className="brand__text">
              Win<span>Exam</span>
            </span>
          </Link>
          <nav className="site-nav" aria-label="Navigation principale">
            <Link href="/">Accueil</Link>
            <Link href="/support">Aide</Link>
            <Link href="/confidentialite">Confidentialité</Link>
          </nav>
        </header>
        <main id="contenu">{children}</main>
        <footer className="site-footer">
          <div className="site-footer__inner">
            <span>
              <strong className="site-footer__brand">WinExam</strong> · tuteur de
              maths Terminale D
            </span>
            <nav aria-label="Liens de pied de page">
              <Link href="/">Accueil</Link>
              <Link href="/support">Aide</Link>
              <Link href="/confidentialite">Confidentialité</Link>
            </nav>
            <span>Prototype · Côte d&apos;Ivoire</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
