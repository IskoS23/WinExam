#!/usr/bin/env python3
"""Tests d'acceptation et de rejet de `tools/verifier.py`.

Lancement : python3 tools/test_verifier.py
"""

import json
import os
import subprocess
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import verifier  # noqa: E402


def verdict(**entree):
    return verifier.executer(entree)


class Calculs(unittest.TestCase):
    def test_calcul_simple(self):
        self.assertEqual(
            verdict(type="calcul", expression="2+3*4", resultat_attendu="14"),
            {"statut": "confirme", "resultat": "14"},
        )

    def test_calcul_faux(self):
        resultat = verdict(type="calcul", expression="2+3*4", resultat_attendu="20")
        self.assertEqual(resultat["statut"], "infirme")
        self.assertEqual(resultat["resultat"], "14")
        self.assertEqual(resultat["propose"], "20")

    def test_calcul_sans_attendu(self):
        self.assertEqual(
            verdict(type="calcul", expression="1/3 + 1/6"),
            {"statut": "calcule", "resultat": "1/2"},
        )

    def test_limite(self):
        self.assertEqual(
            verdict(
                type="limite",
                expression="(2*x^2+3*x-5)/(x-1)",
                variable="x",
                vers=1,
                resultat_attendu="7",
            ),
            {"statut": "confirme", "resultat": "7"},
        )

    def test_limite_en_infini(self):
        self.assertEqual(
            verdict(type="limite", expression="1/x", vers="inf"),
            {"statut": "calcule", "resultat": "0"},
        )

    def test_limite_indeterminee(self):
        self.assertEqual(
            verdict(type="limite", expression="sin(x)/x", vers=0),
            {"statut": "calcule", "resultat": "1"},
        )

    def test_alias_infini(self):
        # Le plan écrit -oo ; on accepte aussi -inf, -infini et -∞.
        for ecrit in ("-oo", "-inf", "-infini", "-∞"):
            with self.subTest(ecrit=ecrit):
                self.assertEqual(
                    verdict(
                        type="limite",
                        expression="x",
                        vers="-inf",
                        resultat_attendu=ecrit,
                    ),
                    {"statut": "confirme", "resultat": "-oo"},
                )
        self.assertEqual(
            verdict(type="suite", expression="1/n", resultat_attendu="+oo"),
            {"statut": "confirme", "resultat": "0"},
        )

    def test_attendu_mauvaise_variable(self):
        self.assertEqual(
            verdict(type="derivee", expression="x^3", resultat_attendu="3*y^2"),
            {
                "statut": "erreur_entree",
                "detail": "resultat_attendu illisible : variable non autorisée : y",
            },
        )

    def test_derivee(self):
        self.assertEqual(
            verdict(type="derivee", expression="x^3", resultat_attendu="3x^2")["statut"],
            "erreur_entree",  # 3x^2 sans * : refusé volontairement
        )
        self.assertEqual(
            verdict(type="derivee", expression="x^3", resultat_attendu="3*x^2"),
            {"statut": "confirme", "resultat": "3*x**2"},
        )

    def test_equation(self):
        self.assertEqual(
            verdict(type="equation", expression="x^2=4", resultat_attendu="-2 ; 2"),
            {"statut": "confirme", "resultat": "-2 ; 2"},
        )

    def test_equation_sans_solution(self):
        self.assertEqual(
            verdict(type="equation", expression="x^2+1=0", resultat_attendu="aucune"),
            {"statut": "confirme", "resultat": "aucune solution"},
        )

    def test_equation_incomplete(self):
        resultat = verdict(type="equation", expression="x^2=4", resultat_attendu="2")
        self.assertEqual(resultat["statut"], "infirme")

    def test_suite(self):
        self.assertEqual(
            verdict(type="suite", expression="1/n", resultat_attendu="0"),
            {"statut": "confirme", "resultat": "0"},
        )

    def test_primitive(self):
        # Toute primitive est acceptée à une constante près.
        self.assertEqual(
            verdict(type="primitive", expression="2*x", resultat_attendu="x^2+5"),
            {"statut": "confirme", "resultat": "x**2"},
        )

    def test_primitive_fausse(self):
        resultat = verdict(type="primitive", expression="2*x", resultat_attendu="x^2+x")
        self.assertEqual(resultat["statut"], "infirme")

    def test_integrale(self):
        self.assertEqual(
            verdict(type="integrale", expression="x^2", bornes=[0, 1]),
            {"statut": "calcule", "resultat": "1/3"},
        )


class Rejets(unittest.TestCase):
    def test_code_arbitraire(self):
        resultat = verdict(type="calcul", expression="__import__('os').system('ls')")
        self.assertEqual(resultat["statut"], "erreur_entree")

    def test_fonction_inconnue(self):
        resultat = verdict(type="calcul", expression="factorial(5)")
        self.assertEqual(resultat["statut"], "erreur_entree")
        self.assertIn("factorial", resultat["detail"])

    def test_attribut(self):
        self.assertEqual(
            verdict(type="calcul", expression="(1).real")["statut"], "erreur_entree"
        )

    def test_multiplication_implicite(self):
        # Volontaire : le modèle doit écrire 2*x, pas 2x.
        self.assertEqual(
            verdict(type="calcul", expression="2x")["statut"], "erreur_entree"
        )

    def test_exposant_delirant(self):
        self.assertEqual(
            verdict(type="calcul", expression="10^10^10")["statut"], "erreur_entree"
        )

    def test_expression_trop_longue(self):
        self.assertEqual(
            verdict(type="calcul", expression="x" * 501)["statut"], "erreur_entree"
        )

    def test_expression_trop_complexe(self):
        self.assertEqual(
            verdict(type="calcul", expression="+".join(["x"] * 120))["statut"],
            "erreur_entree",
        )

    def test_champ_inconnu(self):
        self.assertEqual(
            verdict(type="calcul", expression="1+1", couleur="rouge")["statut"],
            "erreur_entree",
        )

    def test_type_inconnu(self):
        self.assertEqual(verdict(type="magie", expression="1+1")["statut"], "erreur_entree")

    def test_egal_hors_equation(self):
        self.assertEqual(
            verdict(type="derivee", expression="x=2")["statut"], "erreur_entree"
        )

    def test_vers_sans_objet(self):
        self.assertEqual(
            verdict(type="derivee", expression="x^2", vers=2)["statut"], "erreur_entree"
        )

    def test_bornes_manquantes(self):
        self.assertEqual(
            verdict(type="integrale", expression="x^2")["statut"], "erreur_entree"
        )

    def test_variable_invalide(self):
        self.assertEqual(
            verdict(type="derivee", expression="x^2", variable="xy")["statut"],
            "erreur_entree",
        )

    def test_attendu_illisible(self):
        resultat = verdict(type="derivee", expression="x^2", resultat_attendu="deux x")
        self.assertEqual(resultat["statut"], "erreur_entree")


class Protocole(unittest.TestCase):
    def test_cli_stdin_stdout(self):
        chemin = os.path.join(os.path.dirname(os.path.abspath(__file__)), "verifier.py")
        sortie = subprocess.run(
            [sys.executable, chemin],
            input=json.dumps({"type": "calcul", "expression": "7*6"}),
            capture_output=True,
            text=True,
            timeout=30,
        )
        self.assertEqual(sortie.returncode, 0, sortie.stderr)
        self.assertEqual(
            json.loads(sortie.stdout), {"statut": "calcule", "resultat": "42"}
        )

    def test_cli_limite(self):
        # Un vrai calcul, pas seulement 7*6 : couvre les limites de ressources.
        chemin = os.path.join(os.path.dirname(os.path.abspath(__file__)), "verifier.py")
        sortie = subprocess.run(
            [sys.executable, chemin],
            input=json.dumps(
                {
                    "type": "limite",
                    "expression": "(2*x^2+3*x-5)/(x-1)",
                    "vers": 1,
                    "resultat_attendu": "5",
                }
            ),
            capture_output=True,
            text=True,
            timeout=30,
        )
        self.assertEqual(sortie.returncode, 0, sortie.stderr)
        self.assertEqual(
            json.loads(sortie.stdout),
            {"statut": "infirme", "resultat": "7", "propose": "5"},
        )

    def test_cli_json_invalide(self):
        chemin = os.path.join(os.path.dirname(os.path.abspath(__file__)), "verifier.py")
        sortie = subprocess.run(
            [sys.executable, chemin], input="{", capture_output=True, text=True, timeout=30
        )
        self.assertEqual(json.loads(sortie.stdout)["statut"], "erreur_entree")

    def test_entree_non_objet(self):
        self.assertEqual(verifier.executer([1, 2])["statut"], "erreur_entree")


if __name__ == "__main__":
    unittest.main(verbosity=2)
