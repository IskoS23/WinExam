#!/usr/bin/env python3
"""Outil de vérification mathématique WinExam.

Contrat d'entrée/sortie : `tools/contrat-verifier.md`.

Lecture  : un objet JSON sur stdin.
Écriture : un objet JSON sur stdout, toujours (jamais de trace Python brute).

Sécurité : aucune expression n'est évaluée avec eval/exec. Le texte est analysé
par `ast`, puis converti en expression SymPy via une liste blanche de nœuds,
de fonctions et de caractères.
"""

import ast
import contextlib
import json
import signal
import sys
from typing import Any

import sympy as sp

TYPES = {"calcul", "limite", "derivee", "equation", "suite", "primitive", "integrale"}
CHAMPS = {
    "type",
    "expression",
    "variable",
    "vers",
    "bornes",
    "resultat_attendu",
    "reponse_attendue",
}

FONCTIONS = {
    "sqrt": sp.sqrt,
    "abs": sp.Abs,
    "exp": sp.exp,
    "ln": sp.log,
    "log": sp.log,
    "sin": sp.sin,
    "cos": sp.cos,
    "tan": sp.tan,
}
CONSTANTES = {"pi": sp.pi, "e": sp.E}
CARACTERES = set(
    "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
    "+-*/^().,=;{} "
)

MAX_CARACTERES = 500
MAX_NOEUDS = 150
MAX_EXPOSANT = 100
DELAI_SECONDES = 5.0
TOLERANCE = 1e-9


class EntreeInvalide(Exception):
    """Entrée qui ne respecte pas le contrat : réponse `erreur_entree`."""


class DelaiDepasse(Exception):
    """Calcul trop long : réponse `indetermine`."""


def _expirer(signum: int, frame: Any) -> None:
    raise DelaiDepasse("délai de calcul dépassé")


try:  # l'alarme n'existe pas sur toutes les plateformes
    signal.signal(signal.SIGALRM, _expirer)
except (AttributeError, ValueError):
    pass


@contextlib.contextmanager
def delai(secondes: float):
    if not hasattr(signal, "setitimer"):
        yield
        return
    try:
        signal.setitimer(signal.ITIMER_REAL, secondes)
    except (AttributeError, ValueError, OSError):
        yield
        return
    try:
        yield
    finally:
        signal.setitimer(signal.ITIMER_REAL, 0)


# --------------------------------------------------------------------------
# Analyse sûre du texte
# --------------------------------------------------------------------------


def _verifier_caracteres(texte: str) -> None:
    if not isinstance(texte, str) or not texte.strip():
        raise EntreeInvalide("expression vide")
    if len(texte) > MAX_CARACTERES:
        raise EntreeInvalide("expression trop longue")
    interdits = sorted(set(texte) - CARACTERES)
    if interdits:
        raise EntreeInvalide(f"caractère non autorisé : {interdits[0]!r}")


def _construire(noeud: ast.AST, symboles: dict[str, sp.Symbol]):
    if isinstance(noeud, ast.Constant):
        valeur = noeud.value
        if isinstance(valeur, bool) or not isinstance(valeur, (int, float)):
            raise EntreeInvalide("nombre invalide")
        if isinstance(valeur, int):
            return sp.Integer(valeur)
        return sp.Rational(str(valeur))

    if isinstance(noeud, ast.Name):
        nom = noeud.id
        if nom in CONSTANTES:
            return CONSTANTES[nom]
        if nom in FONCTIONS:
            raise EntreeInvalide(f"{nom} doit être suivie de parenthèses")
        if len(nom) == 1 and nom.islower():
            return symboles.setdefault(nom, sp.Symbol(nom))
        raise EntreeInvalide(f"nom non autorisé : {nom}")

    if isinstance(noeud, ast.UnaryOp):
        if isinstance(noeud.op, ast.USub):
            return -_construire(noeud.operand, symboles)
        if isinstance(noeud.op, ast.UAdd):
            return _construire(noeud.operand, symboles)
        raise EntreeInvalide("opérateur unaire non autorisé")

    if isinstance(noeud, ast.BinOp):
        gauche = _construire(noeud.left, symboles)
        droite = _construire(noeud.right, symboles)
        if isinstance(noeud.op, ast.Add):
            return gauche + droite
        if isinstance(noeud.op, ast.Sub):
            return gauche - droite
        if isinstance(noeud.op, ast.Mult):
            return gauche * droite
        if isinstance(noeud.op, ast.Div):
            return gauche / droite
        if isinstance(noeud.op, ast.Pow):
            if droite.is_number and abs(float(sp.N(droite))) > MAX_EXPOSANT:
                raise EntreeInvalide("exposant trop grand")
            return gauche**droite
        raise EntreeInvalide("opérateur non autorisé")

    if isinstance(noeud, ast.Call):
        if not isinstance(noeud.func, ast.Name):
            raise EntreeInvalide("appel de fonction non autorisé")
        nom = noeud.func.id
        if nom not in FONCTIONS:
            raise EntreeInvalide(f"fonction non autorisée : {nom}")
        if noeud.keywords:
            raise EntreeInvalide("arguments nommés interdits")
        if len(noeud.args) != 1:
            raise EntreeInvalide(f"{nom} attend un seul argument")
        return FONCTIONS[nom](_construire(noeud.args[0], symboles))

    raise EntreeInvalide(f"élément non autorisé : {type(noeud).__name__}")


def analyser_expression(texte: str) -> tuple[Any, dict[str, sp.Symbol]]:
    """Transforme un texte en expression SymPy, sans jamais l'exécuter."""
    _verifier_caracteres(texte)
    source = texte.replace("^", "**")
    try:
        arbre = ast.parse(source, mode="eval")
    except SyntaxError:
        raise EntreeInvalide(
            "expression illisible (écrire * pour multiplier et ^ pour la puissance)"
        ) from None
    if sum(1 for _ in ast.walk(arbre)) > MAX_NOEUDS:
        raise EntreeInvalide("expression trop complexe")
    symboles: dict[str, sp.Symbol] = {}
    return _construire(arbre.body, symboles), symboles


def nom_variable(valeur: Any, defaut: str) -> sp.Symbol:
    nom = defaut if valeur is None else valeur
    if not isinstance(nom, str) or len(nom) != 1 or not nom.islower():
        raise EntreeInvalide("variable invalide (une lettre minuscule)")
    if nom in CONSTANTES or nom in FONCTIONS:
        raise EntreeInvalide(f"variable réservée : {nom}")
    return sp.Symbol(nom)


def point(valeur: Any) -> Any:
    if isinstance(valeur, bool):
        raise EntreeInvalide("borne invalide")
    if isinstance(valeur, int):
        return sp.Integer(valeur)
    if isinstance(valeur, float):
        return sp.Rational(str(valeur))
    if isinstance(valeur, str):
        texte = valeur.strip().replace(" ", "")
        if texte in {"inf", "+inf", "infini", "+infini", "oo", "+oo"}:
            return sp.oo
        if texte in {"-inf", "-infini", "-oo"}:
            return -sp.oo
        expression, _ = analyser_expression(texte)
        if expression.free_symbols:
            raise EntreeInvalide("une borne doit être un nombre")
        return expression
    raise EntreeInvalide("borne manquante ou invalide")


# --------------------------------------------------------------------------
# Comparaison
# --------------------------------------------------------------------------


def _egales(gauche: Any, droite: Any) -> bool:
    try:
        if gauche == droite:
            return True
        difference = sp.simplify(gauche - droite)
        if difference == 0:
            return True
        if difference.is_number:
            valeur = abs(complex(sp.N(difference)))
            reference = max(1.0, abs(complex(sp.N(droite))))
            return valeur <= TOLERANCE * reference
        return False
    except Exception:
        return False


def _lire_ensemble(texte: Any) -> list[Any]:
    if not isinstance(texte, str) or not texte.strip():
        raise EntreeInvalide("resultat_attendu invalide")
    contenu = texte.strip()
    if contenu.lower() in {"aucune", "aucune solution", "vide", "∅"}:
        return []
    contenu = contenu.strip("{}[] ")
    if not contenu:
        return []
    morceaux = [m for m in contenu.replace(";", ",").split(",") if m.strip()]
    valeurs = []
    for morceau in morceaux:
        expression, _ = analyser_expression(morceau.strip())
        valeurs.append(expression)
    return valeurs


def _memes_solutions(obtenues: list[Any], attendues: list[Any]) -> bool:
    if len(obtenues) != len(attendues):
        return False
    restantes = list(obtenues)
    for attendue in attendues:
        for i, obtenue in enumerate(restantes):
            if _egales(obtenue, attendue):
                restantes.pop(i)
                break
        else:
            return False
    return True


# --------------------------------------------------------------------------
# Calculs par type
# --------------------------------------------------------------------------


def _non_resolu(resultat: Any) -> bool:
    return resultat.has(sp.Limit, sp.Derivative, sp.Integral) or resultat.has(sp.nan)


def _attendu(entree: dict[str, Any]) -> Any:
    """Accepte `resultat_attendu` (contrat validé) ou `reponse_attendue` (plan v0.1)."""
    presents = [n for n in ("resultat_attendu", "reponse_attendue") if n in entree]
    if len(presents) > 1:
        raise EntreeInvalide(
            "utiliser un seul champ : resultat_attendu ou reponse_attendue"
        )
    return entree.get(presents[0]) if presents else None



def _calculer(type_: str, entree: dict[str, Any]) -> tuple[Any, Any, str]:
    """Renvoie (résultat, attendu normalisé, variable) ; lève EntreeInvalide."""
    texte = entree.get("expression")
    if not isinstance(texte, str) or not texte.strip():
        raise EntreeInvalide("expression manquante")

    if type_ == "equation":
        if texte.count("=") != 1:
            raise EntreeInvalide("une équation doit contenir exactement un signe =")
        gauche, droite = texte.split("=")
        expression, _ = analyser_expression(f"({gauche})-({droite})")
        variable = nom_variable(entree.get("variable"), "x")
        attendu = _attendu(entree)
        return expression, attendu, variable

    if "=" in texte:
        raise EntreeInvalide("le signe = n'est autorisé que pour le type equation")

    expression, symboles = analyser_expression(texte)
    attendu = _attendu(entree)

    if type_ == "calcul":
        return expression, attendu, None

    if type_ == "limite":
        variable = nom_variable(entree.get("variable"), "x")
        if "vers" not in entree:
            raise EntreeInvalide("champ vers manquant pour une limite")
        return sp.limit(expression, variable, point(entree["vers"])), attendu, variable

    if type_ == "suite":
        variable = nom_variable(entree.get("variable"), "n")
        cible = point(entree.get("vers", "inf"))
        return sp.limit(expression, variable, cible), attendu, variable

    if type_ == "derivee":
        variable = nom_variable(entree.get("variable"), "x")
        return sp.diff(expression, variable), attendu, variable

    if type_ == "primitive":
        variable = nom_variable(entree.get("variable"), "x")
        return sp.integrate(expression, variable), attendu, variable

    if type_ == "integrale":
        variable = nom_variable(entree.get("variable"), "x")
        bornes = entree.get("bornes")
        if not isinstance(bornes, list) or len(bornes) != 2:
            raise EntreeInvalide("champ bornes attendu : [a, b]")
        bas, haut = point(bornes[0]), point(bornes[1])
        return sp.integrate(expression, (variable, bas, haut)), attendu, variable

    raise EntreeInvalide(f"type inconnu : {type_}")


def _afficher(resultat: Any) -> str:
    simplifie = sp.simplify(resultat)
    return str(simplifie)


INFINIS = {
    "oo": sp.oo,
    "+oo": sp.oo,
    "inf": sp.oo,
    "+inf": sp.oo,
    "infini": sp.oo,
    "+infini": sp.oo,
    "∞": sp.oo,
    "+∞": sp.oo,
    "-oo": -sp.oo,
    "-inf": -sp.oo,
    "-infini": -sp.oo,
    "-∞": -sp.oo,
}


def _attendu_scalaire(texte: str, variable: Any) -> Any:
    """Lit `resultat_attendu` ; accepte les alias d'infini du plan (`-oo`)."""
    propre = texte.strip().replace(" ", "").lower()
    if propre in INFINIS:
        return INFINIS[propre]
    expression, symboles = analyser_expression(texte)
    if variable is None:
        if symboles:
            raise EntreeInvalide("une valeur numérique est attendue")
        return expression
    inconnus = set(symboles) - {variable.name}
    if inconnus:
        raise EntreeInvalide(f"variable non autorisée : {sorted(inconnus)[0]}")
    return expression


def _verifier(entree: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(entree, dict):
        raise EntreeInvalide("un objet JSON est attendu")
    inconnus = sorted(set(entree) - CHAMPS)
    if inconnus:
        raise EntreeInvalide(f"champ inconnu : {inconnus[0]}")

    type_ = entree.get("type")
    if type_ not in TYPES:
        raise EntreeInvalide("champ type manquant ou inconnu")
    if "vers" in entree and type_ not in {"limite", "suite"}:
        raise EntreeInvalide(f"champ vers sans objet pour le type {type_}")
    if "bornes" in entree and type_ != "integrale":
        raise EntreeInvalide(f"champ bornes sans objet pour le type {type_}")

    resultat, attendu, variable = _calculer(type_, entree)

    # Équations : ensemble de solutions réelles.
    if type_ == "equation":
        solutions = sp.solveset(resultat, variable, domain=sp.S.Reals)
        if solutions is sp.S.EmptySet:
            valeurs: list[Any] = []
        elif isinstance(solutions, sp.FiniteSet):
            valeurs = list(solutions)
            if any(valeur.free_symbols for valeur in valeurs):
                return {
                    "statut": "indetermine",
                    "detail": "la solution dépend d'autres variables",
                }
        else:
            return {
                "statut": "indetermine",
                "detail": "ensemble de solutions non exploitable",
            }
        fourni = "aucune solution" if not valeurs else " ; ".join(
            _afficher(v) for v in sorted(valeurs, key=sp.default_sort_key)
        )
        if attendu is None:
            return {"statut": "calcule", "resultat": fourni}
        try:
            attendues = _lire_ensemble(attendu)
        except EntreeInvalide as erreur:
            raise EntreeInvalide(f"resultat_attendu illisible : {erreur}") from None
        if _memes_solutions(valeurs, attendues):
            return {"statut": "confirme", "resultat": fourni}
        return {"statut": "infirme", "resultat": fourni, "propose": str(attendu)}

    if _non_resolu(resultat) or resultat.has(sp.zoo):
        return {"statut": "indetermine", "detail": "résultat non défini ou non calculé"}

    fourni = _afficher(resultat)
    if attendu is None:
        return {"statut": "calcule", "resultat": fourni}

    if not isinstance(attendu, str) or not attendu.strip():
        raise EntreeInvalide("resultat_attendu invalide")
    try:
        propose = _attendu_scalaire(attendu, variable)
    except EntreeInvalide as erreur:
        raise EntreeInvalide(f"resultat_attendu illisible : {erreur}") from None

    if type_ == "primitive" and variable is not None:
        # Deux primitives sont égales à une constante près.
        accord = _egales(sp.diff(resultat, variable), sp.diff(propose, variable))
    else:
        accord = _egales(resultat, propose)

    if accord:
        return {"statut": "confirme", "resultat": fourni}
    return {"statut": "infirme", "resultat": fourni, "propose": attendu}


def executer(entree: Any) -> dict[str, Any]:
    """Point d'entrée : ne lève jamais, renvoie toujours un verdict JSON."""
    try:
        with delai(DELAI_SECONDES):
            return _verifier(entree)
    except EntreeInvalide as erreur:
        return {"statut": "erreur_entree", "detail": str(erreur)}
    except DelaiDepasse as erreur:
        return {"statut": "indetermine", "detail": str(erreur)}
    except Exception:
        return {"statut": "indetermine", "detail": "calcul impossible"}


def limiter_ressources() -> None:
    try:
        import resource

        # Pas de RLIMIT_AS : sur Android, Python réserve plus de 10 Go d'espace
        # virtuel et toute limite basse fait échouer les calculs SymPy.
        limite = 15  # secondes CPU, en secours de l'alarme de 5 s
        resource.setrlimit(resource.RLIMIT_CPU, (limite, limite))
    except Exception:
        pass


def main() -> int:
    limiter_ressources()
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
