# Contrat `verifier` — outil de calcul WinExam

Outil : `tools/verifier.py` (Python + SymPy). Le bot Node l'appelle de deux façons :
**worker réutilisé** (`tools/worker.py`, une ligne JSON par demande, SymPy reste
chargé) ou, en repli, **script direct** (`python3 tools/verifier.py`, un JSON sur
stdin). Les deux renvoient le même JSON sur stdout.

**Toute évolution de ce contrat doit être répercutée dans le prompt, le bot et
`tools/test_verifier.py`.** Ne jamais modifier un seul côté.

## Entrée

```json
{"type": "limite", "expression": "(2*x^2+3*x-5)/(x-1)", "variable": "x", "vers": 1, "resultat_attendu": "7"}
```

| Champ | Requis | Rôle |
|---|---|---|
| `type` | oui | `calcul`, `limite`, `derivee`, `equation`, `suite`, `primitive`, `integrale` |
| `expression` | oui | expression en texte ; pour `equation`, un seul `=` |
| `variable` | non | une lettre minuscule ; défaut `x`, `n` pour `suite` |
| `vers` | oui pour `limite` | nombre, `"inf"` ou `"-inf"` ; défaut `+inf` pour `suite` |
| `bornes` | oui pour `integrale` | `[a, b]` |
| `resultat_attendu` | non | valeur proposée par le modèle, à vérifier |
| `reponse_attendue` | non | alias du plan v0.1 ; un seul des deux champs à la fois |

Un champ inconnu est refusé. `vers` n'est accepté que pour `limite`/`suite`,
`bornes` que pour `integrale`. La valeur attendue peut être un infini écrit
`oo`, `-oo`, `inf`, `-inf`, `infini`, `-infini` ou `∞`.

| Type | Ce que l'outil calcule |
|---|---|
| `calcul` | simplifie l'expression |
| `limite` | limite au point `vers` |
| `suite` | limite de u(n) quand n → `vers` (défaut +∞) |
| `derivee` | dérivée par rapport à `variable` |
| `equation` | solutions **réelles** de `gauche = droite` |
| `primitive` | une primitive ; comparée à `resultat_attendu` à une constante près |
| `integrale` | intégrale définie entre les `bornes` |

## Sortie

Toujours un seul objet JSON, jamais de trace Python. Cinq statuts :

| Statut | Sens | Champs |
|---|---|---|
| `calcule` | calcul fait, aucun `resultat_attendu` fourni | `resultat` |
| `confirme` | le résultat est égal à `resultat_attendu` | `resultat` |
| `infirme` | désaccord | `resultat` (outil) + `propose` (modèle) |
| `erreur_entree` | entrée hors contrat | `detail` |
| `indetermine` | délai, résultat non défini, solutions non exploitables | `detail` |

Équations : `resultat` vaut `"-2 ; 2"` ou `"aucune solution"` ; l'attendu accepte
`"-2 ; 2"`, `"{-2, 2}"`, `"aucune"`.

Le bot ne peut présenter un résultat comme certain que si le statut est
`calcule` ou `confirme`.

## Écriture des expressions

- Multiplier explicitement : `2*x`, jamais `2x` (refusé, `erreur_entree`).
  Le plan v0.1 écrit `-3x^2+2x-3` : ce format est refusé, le prompt devra imposer `*`.
- Puissance : `^` (ou `**`).
- Fonctions : `sqrt`, `abs`, `exp`, `ln`, `log` (= ln), `sin`, `cos`, `tan`.
- Constantes : `pi`, `e`.
- Décimales : `0.5` est traité comme `1/2` (calcul exact).
- Les `resultat` sont en syntaxe SymPy (`x**2`, `sqrt(2)`, `1/3`) : à reformuler
  pour l'élève, jamais à afficher bruts.

## Garde-fous

- Aucun `eval`/`exec` : analyse par `ast`, puis liste blanche de nœuds, de noms
  et de fonctions.
- Maximum 500 caractères, 150 nœuds, exposant numérique ≤ 100.
- Délai de 5 s (alarme), secours CPU 15 s côté CLI ; aucun accès réseau ni disque.
  Pas de limite mémoire `RLIMIT_AS` : sur Android, Python réserve >10 Go d'espace
  virtuel et une limite basse casserait SymPy.
- Toute erreur inattendue devient `indetermine`, jamais un plantage.

## Exemples

```json
{"type": "derivee", "expression": "x^3", "resultat_attendu": "3*x^2"}
→ {"statut": "confirme", "resultat": "3*x**2"}

{"type": "integrale", "expression": "x^2", "bornes": [0, 1]}
→ {"statut": "calcule", "resultat": "1/3"}

{"type": "equation", "expression": "x^2=4", "resultat_attendu": "2"}
→ {"statut": "infirme", "resultat": "-2 ; 2", "propose": "2"}
```

## Tests

```
python3 tools/test_verifier.py
```

34 tests : calculs, limites (dont alias d'infini), équations, primitives à
constante près, rejets de sécurité, protocole stdin/stdout.
