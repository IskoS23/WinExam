#!/usr/bin/env python3
"""Tests de `tools/graphique.py` et de l'intégration avec `verifier.py`.

Lancement : python3 tools/test_graphique.py
"""

import json
import math
import os
import struct
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import graphique  # noqa: E402
import verifier  # noqa: E402


def entete_png(chemin):
    with open(chemin, "rb") as fichier:
        donnees = fichier.read()
    if donnees[:8] != b"\x89PNG\r\n\x1a\n":
        raise AssertionError("signature PNG absente")
    largeur, hauteur = struct.unpack(">II", donnees[16:24])
    return largeur, hauteur, len(donnees)


class Base(unittest.TestCase):
    def setUp(self):
        self.dossier = tempfile.TemporaryDirectory()

    def tearDown(self):
        self.dossier.cleanup()

    def sortie(self, nom="image.png"):
        return os.path.join(self.dossier.name, nom)


class Courbes(Base):
    def test_parabole(self):
        chemin = self.sortie()
        reponse = graphique.executer(
            {
                "type": "courbe",
                "expression": "x^2",
                "intervalle": [-2, 2],
                "sortie": chemin,
            }
        )
        self.assertEqual(reponse["statut"], "ok", reponse)
        largeur, hauteur, taille = entete_png(chemin)
        self.assertEqual((largeur, hauteur), (900, 620))
        self.assertGreater(taille, 5000)

    def test_hyperbole(self):
        # Discontinuité en 0 : la courbe doit être coupée, pas plantée.
        chemin = self.sortie()
        reponse = graphique.executer(
            {
                "type": "courbe",
                "fonction": "1/x",
                "intervalle": [-2, 2],
                "sortie": chemin,
            }
        )
        self.assertEqual(reponse["statut"], "ok", reponse)
        self.assertGreater(entete_png(chemin)[2], 3000)

    def test_fonction_non_definie(self):
        reponse = graphique.executer(
            {
                "type": "courbe",
                "expression": "sqrt(x)",
                "intervalle": [-2, -0.5],
                "sortie": self.sortie(),
            }
        )
        self.assertEqual(reponse["statut"], "indetermine")
        self.assertEqual(reponse["detail"], "aucune valeur réelle sur l'intervalle")

    def test_sortie_par_defaut(self):
        reponse = graphique.executer(
            {"type": "courbe", "expression": "x", "intervalle": [-1, 1]}
        )
        self.assertEqual(reponse["statut"], "ok", reponse)
        self.assertTrue(os.path.exists(reponse["fichier"]))
        os.remove(reponse["fichier"])


class Tableaux(Base):
    def test_parabole(self):
        reponse = graphique.executer(
            {
                "type": "tableau",
                "expression": "x^2",
                "intervalle": [-2, 2],
                "sortie": self.sortie(),
            }
        )
        self.assertEqual(reponse["statut"], "ok", reponse)
        variations = reponse["variations"]
        self.assertEqual([p["x"] for p in variations["points"]], ["-2", "0", "2"])
        self.assertEqual(
            [i["sens"] for i in variations["intervalles"]],
            ["decroissant", "croissant"],
        )
        self.assertEqual([i["signe"] for i in variations["intervalles"]], ["-", "+"])
        self.assertEqual(variations["points"][1]["valeur"], "0")

    def test_hyperbole(self):
        reponse = graphique.executer(
            {
                "type": "tableau",
                "expression": "1/x",
                "intervalle": [-2, 2],
                "sortie": self.sortie(),
            }
        )
        self.assertEqual(reponse["statut"], "ok", reponse)
        point_central = reponse["variations"]["points"][1]
        self.assertEqual(point_central["x"], "0")
        self.assertIsNone(point_central["valeur"])
        self.assertEqual(point_central["limite_gauche"], "-∞")
        self.assertEqual(point_central["limite_droite"], "∞")

    def test_trou(self):
        # (x^2-1)/(x-1) n'est pas définie en 1, mais sa limite vaut 2.
        reponse = graphique.executer(
            {
                "type": "tableau",
                "expression": "(x^2-1)/(x-1)",
                "intervalle": [-2, 3],
                "sortie": self.sortie(),
            }
        )
        self.assertEqual(reponse["statut"], "ok", reponse)
        trou = reponse["variations"]["points"][1]
        self.assertEqual(trou["x"], "1")
        self.assertIsNone(trou["valeur"])
        self.assertTrue(trou["ouvert"])
        self.assertEqual((trou["limite_gauche"], trou["limite_droite"]), ("2", "2"))

    def test_fonction_constante(self):
        reponse = graphique.executer(
            {
                "type": "tableau",
                "expression": "3",
                "intervalle": [-1, 1],
                "sortie": self.sortie(),
            }
        )
        self.assertEqual(reponse["statut"], "ok", reponse)
        self.assertEqual(reponse["variations"]["intervalles"][0]["sens"], "constant")

    def test_trop_de_points(self):
        reponse = graphique.executer(
            {
                "type": "tableau",
                "expression": "sin(x)",
                "intervalle": [0, 20],
                "sortie": self.sortie(),
            }
        )
        self.assertEqual(reponse["statut"], "indetermine")

    def test_domaine_incomplet(self):
        reponse = graphique.executer(
            {
                "type": "tableau",
                "expression": "sqrt(x)",
                "intervalle": [-1, 1],
                "sortie": self.sortie(),
            }
        )
        self.assertEqual(reponse["statut"], "indetermine")


class Rejets(Base):
    def test_type_par_defaut(self):
        # Le plan n'envoie que {fonction, intervalle} : courbe par défaut.
        reponse = graphique.executer(
            {"fonction": "x^2", "intervalle": [-1, 1], "sortie": self.sortie()}
        )
        self.assertEqual(reponse["statut"], "ok", reponse)
        self.assertEqual((reponse["largeur"], reponse["hauteur"]), (900, 620))

    def test_type_inconnu(self):
        self.assertEqual(
            graphique.executer(
                {
                    "type": "camembert",
                    "expression": "x",
                    "intervalle": [0, 1],
                    "sortie": self.sortie(),
                }
            )["statut"],
            "erreur_entree",
        )

    def test_intervalle_inverse(self):
        self.assertEqual(
            graphique.executer(
                {"type": "courbe", "expression": "x", "intervalle": [1, 0]}
            )["statut"],
            "erreur_entree",
        )

    def test_intervalle_manquant(self):
        self.assertEqual(
            graphique.executer({"type": "courbe", "expression": "x"})["statut"],
            "erreur_entree",
        )

    def test_bornes_infinies(self):
        self.assertEqual(
            graphique.executer(
                {"type": "courbe", "expression": "x", "intervalle": "-inf; 2"}
            )["statut"],
            "erreur_entree",
        )

    def test_expression_et_fonction(self):
        self.assertEqual(
            graphique.executer(
                {
                    "type": "courbe",
                    "expression": "x",
                    "fonction": "x",
                    "intervalle": [0, 1],
                }
            )["statut"],
            "erreur_entree",
        )

    def test_champ_inconnu(self):
        self.assertEqual(
            graphique.executer(
                {
                    "type": "courbe",
                    "expression": "x",
                    "intervalle": [0, 1],
                    "couleur": "rouge",
                }
            )["statut"],
            "erreur_entree",
        )

    def test_code_arbitraire(self):
        self.assertEqual(
            graphique.executer(
                {
                    "type": "courbe",
                    "expression": "__import__('os')",
                    "intervalle": [0, 1],
                }
            )["statut"],
            "erreur_entree",
        )

    def test_egal_refuse(self):
        self.assertEqual(
            graphique.executer(
                {"type": "courbe", "expression": "y=x", "intervalle": [0, 1]}
            )["statut"],
            "erreur_entree",
        )


class Protocole(Base):
    def test_cli(self):
        chemin = self.sortie()
        script = os.path.join(os.path.dirname(os.path.abspath(__file__)), "graphique.py")
        sortie = subprocess.run(
            [sys.executable, script],
            input=json.dumps(
                {
                    "type": "tableau",
                    "expression": "x^2",
                    "intervalle": [-1, 1],
                    "sortie": chemin,
                }
            ),
            capture_output=True,
            text=True,
            timeout=60,
        )
        self.assertEqual(sortie.returncode, 0, sortie.stderr)
        reponse = json.loads(sortie.stdout)
        self.assertEqual(reponse["statut"], "ok", reponse)
        self.assertTrue(os.path.exists(chemin))

    def test_integration_verifier_graphique(self):
        # Même expression, même parseur : les deux outils restent cohérents.
        verification = verifier.executer(
            {"type": "derivee", "expression": "x^2", "resultat_attendu": "2*x"}
        )
        self.assertEqual(verification["statut"], "confirme")
        tracé = graphique.executer(
            {
                "type": "courbe",
                "expression": "x^2",
                "intervalle": [-1, 1],
                "sortie": self.sortie(),
            }
        )
        self.assertEqual(tracé["statut"], "ok")


if __name__ == "__main__":
    unittest.main(verbosity=2)
