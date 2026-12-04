#!/usr/bin/env python3
"""Tests de `tools/worker.py` (transport NDJSON réutilisé).

Lancement : python3 tools/test_worker.py
"""

import json
import os
import subprocess
import sys
import tempfile
import unittest

ICI = os.path.dirname(os.path.abspath(__file__))
SCRIPT = os.path.join(ICI, "worker.py")


class Worker(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.procede = subprocess.Popen(
            [sys.executable, SCRIPT],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            bufsize=1,
        )

    @classmethod
    def tearDownClass(cls):
        cls.procede.stdin.close()
        cls.procede.stdout.close()
        cls.procede.stderr.close()
        cls.procede.terminate()
        cls.procede.wait(timeout=10)

    def envoyer(self, message):
        self.procede.stdin.write(json.dumps(message) + "\n")
        self.procede.stdin.flush()
        ligne = self.procede.stdout.readline()
        self.assertTrue(ligne, "le worker a fermé sa sortie")
        self.assertTrue(ligne.endswith("\n"))
        return json.loads(ligne)

    def test_verifier(self):
        self.assertEqual(
            self.envoyer(
                {
                    "outil": "verifier",
                    "entree": {
                        "type": "derivee",
                        "expression": "x^3",
                        "resultat_attendu": "3*x^2",
                    },
                }
            ),
            {"statut": "confirme", "resultat": "3*x**2"},
        )

    def test_deux_demandes_sur_le_meme_processus(self):
        self.assertEqual(
            self.envoyer(
                {
                    "outil": "verifier",
                    "entree": {
                        "type": "limite",
                        "expression": "(2*x^2+3*x-5)/(x-1)",
                        "vers": 1,
                        "resultat_attendu": "7",
                    },
                }
            ),
            {"statut": "confirme", "resultat": "7"},
        )
        self.assertEqual(
            self.envoyer(
                {"outil": "verifier", "entree": {"type": "calcul", "expression": "7*6"}}
            ),
            {"statut": "calcule", "resultat": "42"},
        )

    def test_graphique(self):
        with tempfile.TemporaryDirectory() as dossier:
            chemin = os.path.join(dossier, "courbe.png")
            reponse = self.envoyer(
                {
                    "outil": "graphique",
                    "entree": {
                        "type": "courbe",
                        "expression": "x^2",
                        "intervalle": [-2, 2],
                        "sortie": chemin,
                    },
                }
            )
            self.assertEqual(reponse["statut"], "ok", reponse)
            self.assertEqual(reponse["fichier"], chemin)
            self.assertTrue(os.path.exists(chemin))

    def test_erreur_entree_ne_tue_pas_le_worker(self):
        self.assertEqual(
            self.envoyer(
                {"outil": "verifier", "entree": {"type": "derivee", "expression": "2x"}}
            )["statut"],
            "erreur_entree",
        )
        self.assertEqual(
            self.envoyer(
                {"outil": "verifier", "entree": {"type": "calcul", "expression": "1+1"}}
            ),
            {"statut": "calcule", "resultat": "2"},
        )

    def test_outil_inconnu(self):
        self.assertEqual(
            self.envoyer({"outil": "magie", "entree": {}}),
            {"statut": "erreur_entree", "detail": "outil inconnu"},
        )

    def test_message_invalide(self):
        self.assertEqual(
            self.envoyer("pas un objet"),
            {"statut": "erreur_entree", "detail": "un objet JSON est attendu"},
        )


class LigneInvalide(unittest.TestCase):
    def test_json_casse(self):
        with tempfile.TemporaryDirectory() as dossier:
            entree = os.path.join(dossier, "entree.txt")
            with open(entree, "w") as fichier:
                fichier.write("{pas du json}\n")
            with open(entree, "rb") as fichier:
                sortie = subprocess.run(
                    [sys.executable, SCRIPT],
                    stdin=fichier,
                    capture_output=True,
                    text=True,
                    timeout=30,
                )
            self.assertEqual(sortie.returncode, 0, sortie.stderr)
            self.assertEqual(
                json.loads(sortie.stdout),
                {"statut": "erreur_entree", "detail": "JSON d'entrée invalide"},
            )


if __name__ == "__main__":
    unittest.main(verbosity=2)
