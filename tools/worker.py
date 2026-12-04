#!/usr/bin/env python3
"""Worker WinExam : garde SymPy chargé entre deux demandes.

Le bot ne relance plus un interpréteur par calcul (2 à 4 s d'import SymPy à
chaque fois). Il démarre ce worker une fois et lui envoie une ligne JSON par
demande ; le worker répond une ligne JSON par demande.

Protocole (NDJSON) :

    → {"outil": "verifier", "entree": {...}}
    ← {"statut": "confirme", "resultat": "3*x**2"}

    → {"outil": "graphique", "entree": {...}}
    ← {"statut": "ok", "fichier": "...", "largeur": 900, "hauteur": 620}

Les entrées restent celles des contrats `contrat-verifier.md` et
`contrat-graphique.md`. Le worker ne fait aucun calcul lui-même : il appelle
`verifier.executer` ou `graphique.executer`, qui appliquent le délai de 5 s.

Différence avec les CLI : pas de `RLIMIT_CPU`, qui s'accumulerait sur la durée
de vie du processus. C'est le bot qui tue le worker en cas de délai dépassé.
"""

import json
import sys
from typing import Any

import graphique
import verifier

LIGNE_MAX = 200_000

OUTILS = {
    "verifier": verifier.executer,
    "graphique": graphique.executer,
}


def traiter(message: Any) -> dict[str, Any]:
    if not isinstance(message, dict):
        return {"statut": "erreur_entree", "detail": "un objet JSON est attendu"}
    entree = message.get("entree")
    outil = message.get("outil")
    if outil not in OUTILS:
        return {"statut": "erreur_entree", "detail": "outil inconnu"}
    return OUTILS[outil](entree)


def main() -> int:
    for ligne in sys.stdin:
        ligne = ligne.strip()
        if not ligne:
            continue
        if len(ligne) > LIGNE_MAX:
            reponse = {"statut": "erreur_entree", "detail": "demande trop longue"}
        else:
            try:
                message = json.loads(ligne)
            except Exception:
                reponse = {
                    "statut": "erreur_entree",
                    "detail": "JSON d'entrée invalide",
                }
            else:
                reponse = traiter(message)
        try:
            sys.stdout.write(json.dumps(reponse, ensure_ascii=False) + "\n")
            sys.stdout.flush()
        except BrokenPipeError:
            return 0
    return 0


if __name__ == "__main__":
    sys.exit(main())
