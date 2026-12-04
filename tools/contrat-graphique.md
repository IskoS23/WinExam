# Contrat `graphique` — courbes et tableaux de variations

Outil : `tools/graphique.py` (Python + SymPy). Même protocole que `verifier.py` :
worker réutilisé (`tools/worker.py`) ou script direct ; un JSON sur stdin, un JSON
sur stdout. La courbe est dessinée par du code, jamais par une image IA.

**Toute évolution de ce contrat doit être répercutée dans le prompt, le bot et
`tools/test_graphique.py`.**

## Entrée

```json
{"type": "courbe", "expression": "x^2", "intervalle": [-2, 2], "sortie": "/tmp/courbe.png"}
```

| Champ | Requis | Rôle |
|---|---|---|
| `type` | non | `courbe` (défaut) ou `tableau` |
| `expression` | oui | expression en texte, une seule variable |
| `fonction` | non | alias de `expression` (plan v0.1) ; un seul des deux |
| `variable` | non | une lettre minuscule ; défaut `x` |
| `intervalle` | oui | `[a, b]` fini et croissant |
| `sortie` | non | chemin du PNG ; défaut : fichier temporaire `winexam-*.png` |

Sans `type`, l'outil trace une **courbe**, car le plan v0.1 n'envoie que
`{"fonction": ..., "intervalle": [...]}`.

## Sortie

| Statut | Sens | Champs |
|---|---|---|
| `ok` | image écrite | `fichier`, `largeur`, `hauteur`, et `variations` pour un tableau |
| `erreur_entree` | entrée hors contrat | `detail` |
| `indetermine` | tracé impossible | `detail` |

Aucun autre statut. Le bot n'envoie le PNG que si le statut est `ok`, puis
supprime le fichier : la bibliothèque d'images n'a pas à être conservée.

`variations` décrit le tableau pour que le bot puisse le commenter en texte :

```json
{
  "points": [
    {"x": "-2", "valeur": "4", "limite_gauche": "", "limite_droite": "", "ouvert": false},
    {"x": "0", "valeur": "0", "limite_gauche": "", "limite_droite": "", "ouvert": false},
    {"x": "2", "valeur": "4", "limite_gauche": "", "limite_droite": "", "ouvert": false}
  ],
  "intervalles": [
    {"debut": "-2", "fin": "0", "sens": "decroissant", "signe": "-"},
    {"debut": "0", "fin": "2", "sens": "croissant", "signe": "+"}
  ]
}
```

- `points` : bornes de l'intervalle, zéros de la dérivée, valeurs interdites.
- `valeur` : `null` quand la fonction n'est pas définie au point.
- `ouvert` : `true` pour un trou (limites finies égales, valeur interdite) ; le
  PNG affiche alors la limite entre parenthèses, par exemple `(2)`.
- `limite_gauche` / `limite_droite` : renseignées seulement si `valeur` est nulle.
- `sens` : `croissant`, `decroissant` ou `constant` ; `signe` : `+`, `-` ou `0`.

## Rendu

- Courbe : PNG 900 × 620, grille, axes, graduations, étiquettes lisibles.
- Tableau : colonnes point / intervalle, lignes `x`, `f'(x)`, `f(x)`, flèches.
- Aucune dépendance externe : le PNG est écrit avec `zlib` et `struct`, et une
  police 5 × 7 interne dessine chiffres, `x`, `f`, `∞`, flèches et parenthèses.
  Matplotlib et Pillow ne sont pas installés (pas de wheels Android), et le dépôt
  reste à 0 FCFA.
- Discontinuités : la courbe est coupée, pas reliée à travers un pôle.
- Au-delà de 6 points particuliers, le tableau est refusé (`indetermine`) :
  illisible sur un téléphone.

## Garde-fous

- Même parseur que `verifier.py` : aucun `eval`, liste blanche, pas de `=`,
  une seule variable, `*` explicite obligatoire.
- Intervalle fini et croissant ; bornes `inf` refusées.
- Délai de 5 s, secours CPU 15 s côté CLI ; aucun accès réseau.
- Écriture limitée au chemin demandé ; le dossier doit exister.
- Toute erreur inattendue devient `indetermine`, jamais un plantage.

## Exemples

```json
{"type": "tableau", "expression": "1/x", "intervalle": [-2, 2]}
→ {"statut": "ok", "fichier": "...", "largeur": 748, "hauteur": 216,
   "variations": {"points": [{"x": "-2", "valeur": "-1/2", ...},
                             {"x": "0", "valeur": null, "limite_gauche": "-∞", "limite_droite": "∞", "ouvert": false},
                             {"x": "2", "valeur": "1/2", ...}], ...}}
```

```json
{"type": "courbe", "expression": "sqrt(x)", "intervalle": [-2, -0.5]}
→ {"statut": "indetermine", "detail": "aucune valeur réelle sur l'intervalle"}
```

```json
{"type": "courbe", "expression": "__import__('os')", "intervalle": [0, 1]}
→ {"statut": "erreur_entree", "detail": "..."}
```

## Tests

```
python3 tools/test_graphique.py
```

21 tests : courbes, discontinuités, tableaux (parabole, hyperbole, trou,
constante), refus d'entrée, protocole stdin/stdout et cohérence avec `verifier.py`.
