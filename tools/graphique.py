#!/usr/bin/env python3
"""Outil graphique WinExam : courbes et tableaux de variations en PNG.

Même protocole que `verifier.py` : un objet JSON sur stdin, un objet JSON sur
stdout. Le tracé est fait par du code (jamais par une image IA) et sans
dépendance externe : le PNG est écrit avec `zlib` et `struct`.

Contrat : `tools/contrat-graphique.md`.
"""

import json
import math
import os
import struct
import sys
import tempfile
import zlib
from typing import Any

import sympy as sp

import verifier

TYPES = {"courbe", "tableau"}
CHAMPS = {"type", "expression", "fonction", "variable", "intervalle", "sortie"}

COULEUR_FOND = (255, 255, 255)
COULEUR_AXE = (40, 40, 40)
COULEUR_GRILLE = (228, 228, 228)
COULEUR_COURBE = (25, 90, 190)
COULEUR_TEXTE = (20, 20, 20)

ECHANTILLONS = 800
MAX_POINTS = 6  # au-delà, le tableau n'est plus lisible sur un téléphone

# Police 5x7 (domaine public, dessin de base) : assez pour les nombres, x, f,
# les signes et les flèches. Toute autre lettre est ignorée au tracé.
GLYPHES = {
    "0": (" ### ", "#   #", "#  ##", "# # #", "##  #", "#   #", " ### "),
    "1": ("  #  ", " ##  ", "  #  ", "  #  ", "  #  ", "  #  ", " ### "),
    "2": (" ### ", "#   #", "    #", "   # ", "  #  ", " #   ", "#####"),
    "3": ("#####", "   # ", "  #  ", "   # ", "    #", "#   #", " ### "),
    "4": ("   # ", "  ## ", " # # ", "#  # ", "#####", "   # ", "   # "),
    "5": ("#####", "#    ", "#### ", "    #", "    #", "#   #", " ### "),
    "6": ("  ## ", " #   ", "#    ", "#### ", "#   #", "#   #", " ### "),
    "7": ("#####", "    #", "   # ", "  #  ", " #   ", " #   ", " #   "),
    "8": (" ### ", "#   #", "#   #", " ### ", "#   #", "#   #", " ### "),
    "9": (" ### ", "#   #", "#   #", " ####", "    #", "   # ", " ##  "),
    "-": ("     ", "     ", "     ", "#####", "     ", "     ", "     "),
    "+": ("     ", "  #  ", "  #  ", "#####", "  #  ", "  #  ", "     "),
    ".": ("     ", "     ", "     ", "     ", "     ", " ##  ", " ##  "),
    "/": ("    #", "    #", "   # ", "  #  ", " #   ", "#    ", "#    "),
    "x": ("     ", "     ", "#   #", " # # ", "  #  ", " # # ", "#   #"),
    "y": ("     ", "     ", "#   #", "#   #", " ####", "    #", " ### "),
    "f": ("  ## ", " #   ", " #   ", "###  ", " #   ", " #   ", " #   "),
    "O": (" ### ", "#   #", "#   #", "#   #", "#   #", "#   #", " ### "),
    "(": ("   # ", "  #  ", " #   ", " #   ", " #   ", "  #  ", "   # "),
    ")": (" #   ", "  #  ", "   # ", "   # ", "   # ", "  #  ", " #   "),
    "'": ("  #  ", "  #  ", "     ", "     ", "     ", "     ", "     "),
    "=": ("     ", "     ", "#####", "     ", "#####", "     ", "     "),
    "π": ("     ", "#####", "  #  ", "  #  ", "  #  ", "  #  ", "  #  "),
    " ": ("     ",) * 7,
}


class Toile:
    """Petit canevas RGB avec écriture PNG sans dépendance."""

    def __init__(self, largeur: int, hauteur: int, fond=COULEUR_FOND):
        self.largeur = largeur
        self.hauteur = hauteur
        self.pixels = bytearray(bytes(fond) * (largeur * hauteur))

    def point(self, x: int, y: int, couleur) -> None:
        x, y = int(x), int(y)
        if 0 <= x < self.largeur and 0 <= y < self.hauteur:
            i = 3 * (y * self.largeur + x)
            self.pixels[i : i + 3] = bytes(couleur)

    def _point_epais(self, x: int, y: int, couleur, epaisseur: int) -> None:
        demi = epaisseur // 2
        for dy in range(-demi, demi + 1):
            for dx in range(-demi, demi + 1):
                self.point(x + dx, y + dy, couleur)

    def ligne(self, x0, y0, x1, y1, couleur, epaisseur: int = 1) -> None:
        x0, y0 = int(round(x0)), int(round(y0))
        x1, y1 = int(round(x1)), int(round(y1))
        dx, dy = abs(x1 - x0), -abs(y1 - y0)
        sx = 1 if x0 < x1 else -1
        sy = 1 if y0 < y1 else -1
        erreur = dx + dy
        while True:
            self._point_epais(x0, y0, couleur, epaisseur)
            if x0 == x1 and y0 == y1:
                break
            e2 = 2 * erreur
            if e2 >= dy:
                erreur += dy
                x0 += sx
            if e2 <= dx:
                erreur += dx
                y0 += sy

    def rectangle(self, x0, y0, x1, y1, couleur, epaisseur: int = 1) -> None:
        self.ligne(x0, y0, x1, y0, couleur, epaisseur)
        self.ligne(x1, y0, x1, y1, couleur, epaisseur)
        self.ligne(x1, y1, x0, y1, couleur, epaisseur)
        self.ligne(x0, y1, x0, y0, couleur, epaisseur)

    def _carre(self, x, y, taille, couleur) -> None:
        for dy in range(taille):
            for dx in range(taille):
                self.point(x + dx, y + dy, couleur)

    def _cercle(self, cx, cy, rayon, couleur, epaisseur: int = 1, segments: int = 18) -> None:
        precedent = None
        for i in range(segments + 1):
            angle = 2 * math.pi * i / segments
            courant = (
                cx + rayon * math.cos(angle),
                cy + rayon * math.sin(angle),
            )
            if precedent is not None:
                self.ligne(precedent[0], precedent[1], courant[0], courant[1], couleur, epaisseur)
            precedent = courant

    def _avance(self, caractere: str, echelle: int) -> int:
        if caractere == "∞":
            return 13 * echelle
        if caractere in "→↗↘":
            return 9 * echelle
        return 6 * echelle

    def largeur_texte(self, texte: str, echelle: int = 2) -> int:
        if not texte:
            return 0
        return sum(self._avance(c, echelle) for c in texte) - echelle

    def texte(self, x, y, texte: str, echelle: int = 2, couleur=COULEUR_TEXTE) -> None:
        for caractere in texte:
            avance = self._avance(caractere, echelle)
            if caractere == "∞":
                rayon = 3 * echelle
                centre_y = y + 4 * echelle
                self._cercle(x + 4 * echelle, centre_y, rayon, couleur, max(1, echelle // 2))
                self._cercle(x + 10 * echelle, centre_y, rayon, couleur, max(1, echelle // 2))
            elif caractere in "→↗↘":
                s = echelle
                if caractere == "→":
                    self.ligne(x, y + 4 * s, x + 7 * s, y + 4 * s, couleur, max(1, s // 2))
                    self.ligne(x + 7 * s, y + 4 * s, x + 4 * s, y + 2 * s, couleur, max(1, s // 2))
                    self.ligne(x + 7 * s, y + 4 * s, x + 4 * s, y + 6 * s, couleur, max(1, s // 2))
                elif caractere == "↗":
                    self.ligne(x, y + 8 * s, x + 7 * s, y + 1 * s, couleur, max(1, s // 2))
                    self.ligne(x + 7 * s, y + 1 * s, x + 3 * s, y + 1 * s, couleur, max(1, s // 2))
                    self.ligne(x + 7 * s, y + 1 * s, x + 7 * s, y + 5 * s, couleur, max(1, s // 2))
                else:
                    self.ligne(x, y + 1 * s, x + 7 * s, y + 8 * s, couleur, max(1, s // 2))
                    self.ligne(x + 7 * s, y + 8 * s, x + 3 * s, y + 8 * s, couleur, max(1, s // 2))
                    self.ligne(x + 7 * s, y + 8 * s, x + 7 * s, y + 4 * s, couleur, max(1, s // 2))
            else:
                motif = GLYPHES.get(caractere)
                if motif:
                    for ligne, rangee in enumerate(motif):
                        for colonne, bit in enumerate(rangee):
                            if bit == "#":
                                self._carre(
                                    x + colonne * echelle,
                                    y + ligne * echelle,
                                    echelle,
                                    couleur,
                                )
            x += avance

    def texte_centre(self, cx, y, texte: str, echelle: int = 2, couleur=COULEUR_TEXTE) -> None:
        self.texte(cx - self.largeur_texte(texte, echelle) // 2, y, texte, echelle, couleur)

    def enregistrer(self, chemin: str) -> None:
        rangees = [
            b"\x00" + bytes(self.pixels[3 * y * self.largeur : 3 * (y + 1) * self.largeur])
            for y in range(self.hauteur)
        ]
        donnees = zlib.compress(b"".join(rangees), 9)

        def bloc(nom: bytes, contenu: bytes) -> bytes:
            return (
                struct.pack(">I", len(contenu))
                + nom
                + contenu
                + struct.pack(">I", zlib.crc32(nom + contenu) & 0xFFFFFFFF)
            )

        entete = struct.pack(">IIBBBBB", self.largeur, self.hauteur, 8, 2, 0, 0, 0)
        with open(chemin, "wb") as fichier:
            fichier.write(b"\x89PNG\r\n\x1a\n")
            fichier.write(bloc(b"IHDR", entete))
            fichier.write(bloc(b"IDAT", donnees))
            fichier.write(bloc(b"IEND", b""))


# --------------------------------------------------------------------------
# Lecture de l'entrée
# --------------------------------------------------------------------------


def _expression(entree: dict[str, Any]) -> tuple[Any, sp.Symbol]:
    textes = [n for n in ("expression", "fonction") if n in entree]
    if len(textes) > 1:
        raise verifier.EntreeInvalide(
            "utiliser un seul champ : expression ou fonction"
        )
    if not textes:
        raise verifier.EntreeInvalide("champ expression (ou fonction) manquant")
    texte = entree[textes[0]]
    if not isinstance(texte, str) or not texte.strip():
        raise verifier.EntreeInvalide("expression vide")
    if "=" in texte:
        raise verifier.EntreeInvalide("le signe = n'est pas autorisé ici")
    expression, _ = verifier.analyser_expression(texte)
    variable = verifier.nom_variable(entree.get("variable"), "x")
    if expression.free_symbols - {variable}:
        raise verifier.EntreeInvalide("une seule variable est autorisée")
    return expression, variable


def _intervalle(entree: dict[str, Any]) -> tuple[Any, Any, float, float]:
    valeurs = entree.get("intervalle")
    if not isinstance(valeurs, list) or len(valeurs) != 2:
        raise verifier.EntreeInvalide("champ intervalle attendu : [a, b]")
    debut = verifier.point(valeurs[0])
    fin = verifier.point(valeurs[1])
    if debut.is_infinite or fin.is_infinite:
        raise verifier.EntreeInvalide("bornes finies requises")
    a, b = float(sp.N(debut)), float(sp.N(fin))
    if not a < b:
        raise verifier.EntreeInvalide("l'intervalle doit être croissant")
    return debut, fin, a, b


def _chemin_sortie(entree: dict[str, Any]) -> str:
    chemin = entree.get("sortie")
    if chemin is None:
        descripteur, chemin = tempfile.mkstemp(prefix="winexam-", suffix=".png")
        os.close(descripteur)
        return chemin
    if not isinstance(chemin, str) or not chemin.strip():
        raise verifier.EntreeInvalide("sortie invalide")
    dossier = os.path.dirname(os.path.abspath(chemin))
    if not os.path.isdir(dossier):
        raise verifier.EntreeInvalide("dossier de sortie introuvable")
    return chemin


# --------------------------------------------------------------------------
# Courbe
# --------------------------------------------------------------------------


def _lambdifier(expression, variable):
    try:
        return sp.lambdify(variable, expression, modules="math")
    except Exception:
        return None


def _evaluer(fonction, x: float):
    try:
        valeur = fonction(x)
    except Exception:
        return None
    if isinstance(valeur, complex):
        if abs(valeur.imag) > 1e-12:
            return None
        valeur = valeur.real
    try:
        valeur = float(valeur)
    except (TypeError, ValueError):
        return None
    if math.isnan(valeur) or math.isinf(valeur):
        return None
    return valeur


def _quantile(valeurs, proportion: float) -> float:
    index = min(len(valeurs) - 1, max(0, int(proportion * (len(valeurs) - 1))))
    return valeurs[index]


def _borne_y(valeurs):
    triees = sorted(valeurs)
    bas = _quantile(triees, 0.05)
    haut = _quantile(triees, 0.95)
    if haut - bas < 1e-9:
        bas, haut = bas - 1.0, haut + 1.0
    marge = 0.15 * (haut - bas)
    return bas - marge, haut + marge


def _pas_joli(etendue: float, cible: int = 8) -> float:
    if etendue <= 0:
        return 1.0
    brut = etendue / cible
    exposant = math.floor(math.log10(brut))
    base = brut / (10**exposant)
    for candidat in (1.0, 2.0, 5.0):
        if base <= candidat:
            return candidat * (10**exposant)
    return 10.0 ** (exposant + 1)


def _graduations(debut: float, fin: float, cible: int = 8):
    pas = _pas_joli(fin - debut, cible)
    premiere = math.ceil(debut / pas - 1e-9) * pas
    valeurs = []
    valeur = premiere
    while valeur <= fin + pas * 1e-9 and len(valeurs) < 40:
        valeurs.append(0.0 if abs(valeur) < pas * 1e-9 else valeur)
        valeur += pas
    return valeurs, pas


def _etiquette(valeur: float) -> str:
    if abs(valeur) >= 1e5 or (valeur != 0 and abs(valeur) < 1e-3):
        return f"{valeur:.0e}".replace("e+0", "e").replace("e+", "e")
    texte = f"{valeur:.2f}".rstrip("0").rstrip(".")
    return "0" if texte in ("", "-0") else texte


def _tracer_courbe(expression, variable, a: float, b: float, chemin: str):
    fonction = _lambdifier(expression, variable)
    if fonction is None:
        return None, "fonction non traçable"
    abscisses = [a + (b - a) * i / (ECHANTILLONS - 1) for i in range(ECHANTILLONS)]
    ordonnees = [_evaluer(fonction, x) for x in abscisses]
    finies = [y for y in ordonnees if y is not None]
    if not finies:
        return None, "aucune valeur réelle sur l'intervalle"

    ymin, ymax = _borne_y(finies)

    largeur, hauteur = 900, 620
    gauche, droite, haut, bas = 84, 40, 40, 64
    toile = Toile(largeur, hauteur)
    trace_l = largeur - gauche - droite
    trace_h = hauteur - haut - bas

    def px(x: float) -> int:
        return int(round(gauche + (x - a) / (b - a) * trace_l))

    def py(y: float) -> int:
        return int(round(haut + (ymax - y) / (ymax - ymin) * trace_h))

    graduations_x, _ = _graduations(a, b)
    graduations_y, _ = _graduations(ymin, ymax, 7)

    for valeur in graduations_x:
        x = px(valeur)
        toile.ligne(x, haut, x, haut + trace_h, COULEUR_GRILLE)
    for valeur in graduations_y:
        y = py(valeur)
        toile.ligne(gauche, y, gauche + trace_l, y, COULEUR_GRILLE)

    # Axes : au zéro s'il est visible, sinon au bord.
    y_zero = py(0.0) if ymin <= 0 <= ymax else haut + trace_h
    x_zero = px(0.0) if a <= 0 <= b else gauche
    toile.ligne(gauche, y_zero, gauche + trace_l, y_zero, COULEUR_AXE, 2)
    toile.ligne(x_zero, haut, x_zero, haut + trace_h, COULEUR_AXE, 2)

    for valeur in graduations_x:
        x = px(valeur)
        etiquette = _etiquette(valeur)
        largeur_etiquette = toile.largeur_texte(etiquette, 2)
        x_texte = min(max(0, x - largeur_etiquette // 2), largeur - largeur_etiquette)
        toile.ligne(x, y_zero - 4, x, y_zero + 4, COULEUR_AXE)
        toile.texte(x_texte, y_zero + 8, etiquette, 2)
    for valeur in graduations_y:
        y = py(valeur)
        toile.ligne(x_zero - 4, y, x_zero + 4, y, COULEUR_AXE)
        etiquette = _etiquette(valeur)
        x_texte = x_zero - 10 - toile.largeur_texte(etiquette, 2)
        if x_texte < 0:
            x_texte = x_zero + 10
        toile.texte(x_texte, y - 7, etiquette, 2)

    toile.texte(gauche + trace_l - 10, haut + trace_h - 4, "x", 2)
    toile.texte(gauche + 6, haut - 6, "y", 2)

    precedent = None
    for x, y in zip(abscisses, ordonnees):
        if y is None or not (ymin <= y <= ymax):
            precedent = None
            continue
        courant = (px(x), py(y))
        if precedent is not None:
            toile.ligne(precedent[0], precedent[1], courant[0], courant[1], COULEUR_COURBE, 2)
        precedent = courant

    toile.enregistrer(chemin)
    return {"largeur": largeur, "hauteur": hauteur}, None


# --------------------------------------------------------------------------
# Tableau de variations
# --------------------------------------------------------------------------


def _solutions_reelles(expression, variable, a: float, b: float):
    try:
        ensemble = sp.solveset(expression, variable, domain=sp.S.Reals)
    except Exception:
        ensemble = None
    if isinstance(ensemble, sp.FiniteSet):
        return [solution for solution in ensemble if solution.is_real]
    return _scan_signes(expression, variable, a, b)


def _scan_signes(expression, variable, a: float, b: float):
    fonction = _lambdifier(expression, variable)
    if fonction is None:
        return []
    pas = (b - a) / 400
    precedent = None
    solutions = []
    for i in range(401):
        x = a + i * pas
        y = _evaluer(fonction, x)
        if y is None:
            precedent = None
            continue
        if precedent is not None and precedent[1] * y < 0:
            bas, haut = x - pas, x
            for _ in range(60):
                milieu = (bas + haut) / 2
                valeur = _evaluer(fonction, milieu)
                if valeur is None:
                    break
                if valeur * _evaluer(fonction, bas) <= 0:
                    haut = milieu
                else:
                    bas = milieu
            solutions.append(sp.Float((bas + haut) / 2))
        if y != 0:
            precedent = (x, y)
    return solutions


def _points_particuliers(expression, variable, a: float, b: float):
    derivee = sp.diff(expression, variable)
    candidats = [sp.Rational(str(a)), sp.Rational(str(b))]
    candidats += _solutions_reelles(derivee, variable, a, b)
    numerateur, denominateur = sp.fraction(sp.together(expression))
    if denominateur != 1:
        candidats += _solutions_reelles(denominateur, variable, a, b)

    points = []
    for valeur in candidats:
        try:
            x = float(sp.N(valeur))
        except (TypeError, ValueError):
            continue
        if not (a - 1e-9 <= x <= b + 1e-9):
            continue
        if any(abs(x - deja) < 1e-9 for deja, _ in points):
            continue
        points.append((x, valeur))
    points.sort(key=lambda element: element[0])
    return points, derivee


def _limite(expression, variable, point, direction: str):
    try:
        return sp.simplify(sp.limit(expression, variable, point, direction))
    except Exception:
        return None


def _affichage(valeur) -> str:
    if valeur is None:
        return ""
    if valeur == sp.oo:
        return "∞"
    if valeur == -sp.oo:
        return "-∞"
    if valeur is sp.nan or valeur is sp.zoo:
        return ""
    if isinstance(valeur, sp.Float):
        return _format_nombre(float(valeur))
    if valeur.is_Integer:
        return str(valeur)
    if valeur.is_Rational:
        return f"{valeur.p}/{valeur.q}"
    try:
        nombre = float(sp.N(valeur))
    except (TypeError, ValueError):
        return ""
    return _format_nombre(nombre)


def _format_nombre(nombre: float) -> str:
    if math.isinf(nombre):
        return "∞" if nombre > 0 else "-∞"
    if abs(nombre) >= 1e5:
        return f"{nombre:.0e}".replace("e+0", "e").replace("e+", "e")
    texte = f"{nombre:.2f}".rstrip("0").rstrip(".")
    return texte if texte not in ("", "-0") else "0"


def _affichage_x(valeur) -> str:
    if isinstance(valeur, sp.Float):
        return _format_nombre(float(valeur))
    texte = str(sp.simplify(valeur)).replace("pi", "π")
    if all(caractere in GLYPHES or caractere in "∞→↗↘" for caractere in texte):
        return texte
    return _affichage(valeur)


def _valeur_au_point(expression, variable, point):
    try:
        valeur = sp.simplify(expression.subs(variable, point))
    except Exception:
        valeur = None
    if valeur is not None and valeur.is_finite:
        return valeur, None, None
    return None, _limite(expression, variable, point, "-"), _limite(expression, variable, point, "+")


def _tableau(expression, variable, a: float, b: float, chemin: str):
    points, derivee = _points_particuliers(expression, variable, a, b)
    if len(points) > MAX_POINTS:
        return None, "trop de points particuliers pour un tableau lisible"

    fonction_derivee = _lambdifier(derivee, variable)
    if fonction_derivee is None:
        return None, "dérivée non calculable"

    valeurs = []
    for x, exact in points:
        valeur, gauche, droite = _valeur_au_point(expression, variable, exact)
        # Trou : la valeur est interdite mais les deux limites finies coïncident.
        ouvert = (
            valeur is None
            and gauche is not None
            and droite is not None
            and gauche.is_finite
            and droite.is_finite
            and gauche == droite
        )
        if valeur is not None:
            texte = _affichage(valeur)
        elif ouvert:
            texte = f"({_affichage(gauche)})"
        else:
            texte = "/".join(t for t in (_affichage(gauche), _affichage(droite)) if t) or "?"
        valeurs.append(
            {
                "x": _affichage_x(exact),
                "valeur": valeur,
                "gauche": gauche,
                "droite": droite,
                "ouvert": ouvert,
                "texte": texte,
            }
        )

    intervalles = []
    for i in range(len(points) - 1):
        milieu = (points[i][0] + points[i + 1][0]) / 2
        if _evaluer(fonction_derivee, milieu) is None:
            return None, "fonction non définie ou non dérivable sur l'intervalle"
        if _evaluer(_lambdifier(expression, variable), milieu) is None:
            return None, "fonction non définie sur une partie de l'intervalle"
        signe = _evaluer(fonction_derivee, milieu)
        if signe > 1e-9:
            sens, marque = "croissant", "+"
        elif signe < -1e-9:
            sens, marque = "decroissant", "-"
        else:
            sens, marque = "constant", "0"
        intervalles.append(
            {
                "debut": _affichage_x(points[i][1]),
                "fin": _affichage_x(points[i + 1][1]),
                "sens": sens,
                "signe": marque,
            }
        )

    # Rendu : colonnes alternées point / intervalle.
    marge = 24
    largeur_etiquette, largeur_point, largeur_intervalle = 100, 100, 150
    hauteur_ligne = 56
    largeur = (
        2 * marge
        + largeur_etiquette
        + len(points) * largeur_point
        + max(0, len(points) - 1) * largeur_intervalle
    )
    hauteur = 2 * marge + 3 * hauteur_ligne
    toile = Toile(largeur, hauteur)

    colonnes = [marge, marge + largeur_etiquette]
    for i in range(len(points)):
        colonnes.append(colonnes[-1] + largeur_point)
        if i < len(points) - 1:
            colonnes.append(colonnes[-1] + largeur_intervalle)

    for x in colonnes:
        toile.ligne(x, marge, x, hauteur - marge, COULEUR_AXE, 2)
    for i in range(4):
        y = marge + i * hauteur_ligne
        toile.ligne(marge, y, largeur - marge, y, COULEUR_AXE, 2)

    etiquettes = ("x", "f'(x)", "f(x)")
    for ligne, etiquette in enumerate(etiquettes):
        y = marge + ligne * hauteur_ligne + (hauteur_ligne - 14) // 2
        toile.texte(marge + 12, y, etiquette, 2)

    for i, element in enumerate(valeurs):
        centre = (colonnes[1 + 2 * i] + colonnes[2 + 2 * i]) / 2
        y = marge + (hauteur_ligne - 14) // 2
        toile.texte_centre(centre, y, element["x"], 2)
        y = marge + hauteur_ligne + (hauteur_ligne - 14) // 2
        derivee_ici = _evaluer(fonction_derivee, points[i][0])
        if derivee_ici is not None and abs(derivee_ici) <= 1e-9:
            toile.texte_centre(centre, y, "0", 2)
        y = marge + 2 * hauteur_ligne + (hauteur_ligne - 14) // 2
        toile.texte_centre(centre, y, element["texte"], 2)

    for i, intervalle in enumerate(intervalles):
        centre = (colonnes[2 + 2 * i] + colonnes[3 + 2 * i]) / 2
        y = marge + hauteur_ligne + (hauteur_ligne - 14) // 2
        toile.texte_centre(centre, y, intervalle["signe"], 2)
        y = marge + 2 * hauteur_ligne + (hauteur_ligne - 14) // 2
        fleche = "↗" if intervalle["sens"] == "croissant" else "↘" if intervalle["sens"] == "decroissant" else "→"
        toile.texte_centre(centre, y, fleche, 3)

    toile.enregistrer(chemin)
    return {
        "largeur": largeur,
        "hauteur": hauteur,
        "variations": {
            "points": [
                {
                    "x": element["x"],
                    "valeur": _affichage(element["valeur"])
                    if element["valeur"] is not None
                    else None,
                    "limite_gauche": _affichage(element["gauche"]),
                    "limite_droite": _affichage(element["droite"]),
                    "ouvert": element["ouvert"],
                }
                for element in valeurs
            ],
            "intervalles": intervalles,
        },
    }, None


# --------------------------------------------------------------------------
# Protocole
# --------------------------------------------------------------------------


def _verifier(entree: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(entree, dict):
        raise verifier.EntreeInvalide("un objet JSON est attendu")
    inconnus = sorted(set(entree) - CHAMPS)
    if inconnus:
        raise verifier.EntreeInvalide(f"champ inconnu : {inconnus[0]}")
    type_ = entree.get("type", "courbe")
    if type_ not in TYPES:
        raise verifier.EntreeInvalide("champ type inconnu")

    expression, variable = _expression(entree)
    _, _, a, b = _intervalle(entree)
    chemin = _chemin_sortie(entree)

    if type_ == "courbe":
        resultat, erreur = _tracer_courbe(expression, variable, a, b, chemin)
    else:
        resultat, erreur = _tableau(expression, variable, a, b, chemin)
    if erreur is not None:
        return {"statut": "indetermine", "detail": erreur}

    reponse = {"statut": "ok", "fichier": chemin, **resultat}
    return reponse


def executer(entree: Any) -> dict[str, Any]:
    try:
        with verifier.delai(verifier.DELAI_SECONDES):
            return _verifier(entree)
    except verifier.EntreeInvalide as erreur:
        return {"statut": "erreur_entree", "detail": str(erreur)}
    except verifier.DelaiDepasse as erreur:
        return {"statut": "indetermine", "detail": str(erreur)}
    except Exception:
        return {"statut": "indetermine", "detail": "tracé impossible"}


def main() -> int:
    verifier.limiter_ressources()
    try:
        entree = json.load(sys.stdin)
    except Exception:
        verdict = {"statut": "erreur_entree", "detail": "JSON d'entrée invalide"}
    else:
        verdict = executer(entree)
    json.dump(verdict, sys.stdout, ensure_ascii=False)
    sys.stdout.write("\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
