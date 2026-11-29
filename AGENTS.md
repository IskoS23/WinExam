# AGENTS.md — WinExam

> Consignes destinées aux agents IA qui interviennent dans le dépôt WinExam.
> Ce fichier complète le cahier des charges et le plan de code. Il ne les remplace pas et ne prend pas de décisions produit à la place de l'équipe.

## 1. Mission du projet

WinExam est un tuteur de révision sur Telegram, basé sur l'IA, destiné au départ aux élèves de **Terminale D en Côte d'Ivoire**, pour les **mathématiques**.

Sa mission est d'aider l'élève à comprendre une méthode et à progresser. WinExam ne doit pas simplement fournir une réponse à recopier : il guide l'élève étape par étape, vérifie les calculs importants et propose des exercices.

## 2. Documents de référence et décisions

Avant toute modification importante, consulter les documents du projet :
- le cahier des charges WinExam ;
- le plan de code et prompt WinExam ;
- les éventuelles décisions écrites plus récentes de l'équipe.

Règles de priorité :
1. Une décision explicite et récente de l'utilisateur ou de l'équipe prévaut.
2. Le plan de code décrit l'organisation technique et le comportement attendu du bot.
3. Le cahier des charges décrit le besoin produit, les utilisateurs, le périmètre et les contraintes.
4. Si deux documents se contredisent ou laissent un point ouvert, **ne pas inventer une décision**. Signaler précisément le point et continuer uniquement sur les parties qui ne dépendent pas de ce choix.

Ne pas réécrire, remplacer ou « améliorer » spontanément les décisions du projet. Ne pas élargir le périmètre sans demande.

## 3. Périmètre actuel

### Inclus dans le projet initial
- Terminale D ;
- mathématiques ;
- tutorat guidé, une étape à la fois ;
- questions écrites et photos d'exercices ;
- diagnostic de 5 questions ;
- exercices et corrections personnalisées ;
- suivi de l'état et de la progression de l'élève ;
- bulletin à la demande ;
- quota gratuit quotidien ;
- signalement d'une réponse incorrecte avec le mot-clé `erreur` ;
- graphiques et tableaux de variations générés par du code lorsque nécessaire.

Le moteur doit pouvoir accueillir progressivement les chapitres prévus. Commencer par le chapitre effectivement choisi et documenté ; ne pas créer artificiellement le contenu des autres chapitres.

### Hors périmètre initial
- autres classes ou séries ;
- autres matières ;
- application Android native ;
- publicité ;
- schémas complexes de physique ;
- fonctionnalités non prévues dans les documents de référence.

Si une demande dépasse ce périmètre, l'indiquer et ne pas l'implémenter sans validation.

## 4. Contraintes de travail

- Le budget de départ est de **0 FCFA tant que le projet n'est pas prouvé**.
- Le développement est réalisé principalement sur tablette, avec un environnement de développement accessible dans le navigateur si nécessaire.
- Le rythme de travail prévu est d'environ **un samedi par semaine**.
- Le dépôt GitHub doit rester privé.
- Les livraisons doivent être petites, testables et compréhensibles.
- Ne pas ajouter de dépendance payante, de service payant ou d'infrastructure coûteuse sans validation préalable.

## 5. Architecture et responsabilités

Respecter l'architecture déjà définie dans le plan de code. Ne pas déplacer ou renommer les modules sans nécessité technique démontrée et validation.

### Bot Node.js

Le bot gère notamment :
- le démarrage et la connexion à l'API Bot de Telegram ;
- la réception et l'envoi des messages, images et boutons ;
- le routage des demandes : accueil, diagnostic, explication, exercice, bulletin et erreur ;
- les quotas ;
- les appels au modèle de langage ;
- l'état de l'élève ;
- la recherche dans la bibliothèque pédagogique ;
- les demandes de vérification mathématique et de graphiques ;
- les bulletins et les signalements d'erreur.

### Outils Python

Le plan de code prévoit des outils Python pour :
- les vérifications mathématiques (notamment limites, dérivées, équations et suites) ;
- les courbes et tableaux de variations ;
- la validation de la bibliothèque pédagogique.

Garder une séparation claire : le bot orchestre la conversation et les services ; les outils de calcul réalisent les opérations spécialisées.

### Décisions techniques récentes

Ces décisions de l'utilisateur prévalent sur les documents plus anciens. Si un document mentionne encore une option écartée, appliquer la décision ci-dessous et signaler le passage à mettre à jour.

- **Canal : Telegram** (API Bot officielle) à la place de WhatsApp. Les mentions de WhatsApp dans le cahier des charges ou le plan de code sont dépassées.
- **Base de données : Supabase (PostgreSQL)**, avec des migrations SQL appliquées par terminal via la CLI Supabase. Les mentions de Firestore sont des exemples dépassés.

### Base de données et migrations

- Les migrations SQL sont versionnées dans `supabase/migrations/`, dans Git.
- Une migration par changement, créée avec `supabase migration new <nom>`. Ne jamais modifier une migration déjà appliquée : en créer une nouvelle.
- Activer la sécurité au niveau des lignes (RLS) sur toutes les tables, sans politique publique. Seul le serveur accède à la base, avec la clé secrète en variable d'environnement.
- Identifier l'élève par son identifiant Telegram interne. Ne pas stocker de nom, pseudo ou numéro de téléphone sans décision explicite.
- Annoncer chaque migration avant de l'appliquer et vérifier le résultat après `db push`.

### Points techniques non figés

Les documents laissent certains choix ouverts ou présentent des options différentes :
- le cahier des charges évoque Node.js pour l'ensemble, tandis que le plan de code prévoit Node.js pour le bot et Python pour les outils ;
- la bibliothèque Telegram à utiliser pour Node.js (à proposer puis faire valider avant installation) ;
- l'environnement d'hébergement et le fournisseur de modèle doivent respecter le budget et les limites du prototype.

Ne tranche pas ces choix de toi-même. N'introduis pas une nouvelle technologie pour remplacer une option existante sans demande explicite.

## 6. Règles pédagogiques obligatoires

Le comportement de WinExam doit respecter les règles suivantes :

1. Tutoyer l'élève.
2. Employer un français simple, clair, encourageant et patient.
3. Ne pas donner le résultat final dès le début.
4. Avancer une étape à la fois.
5. Poser une courte question de guidage et attendre la réponse de l'élève.
6. En cas d'erreur, expliquer sans se moquer et proposer un indice.
7. Après deux blocages sur la même étape, expliquer l'étape complètement.
8. Donner le résultat complet après le raisonnement, puis proposer un exercice similaire.
9. Choisir les méthodes à partir de la bibliothèque pédagogique et du programme de Terminale D.
10. Si aucune méthode de la bibliothèque ne correspond, le dire clairement au lieu d'inventer une méthode présentée comme officielle.

Les messages Telegram doivent rester courts : **8 lignes maximum**, une idée à la fois. Utiliser les notations mathématiques en texte simple (par exemple `x²`, `√`, `∞`, `≤`, `→`) et ne pas utiliser de LaTeX dans les messages ordinaires.

## 7. Périmètre des réponses et comportement hors sujet

- Pour le prototype, répondre uniquement aux demandes de mathématiques de Terminale D couvertes par les ressources disponibles.
- Pour un sujet non pris en charge, répondre : « Cette partie arrive bientôt. Patiente jusqu’à une mise à jour. »
- Si la demande est incomprise, demander à l'élève de la reformuler.
- Ne jamais promettre une note, la réussite au BAC ou un résultat scolaire garanti.
- Le diagnostic et le bulletin sont indicatifs et ne constituent pas des notes officielles.
- Ne jamais faire croire qu'un calcul a été vérifié si l'outil de vérification n'a pas confirmé le résultat.

## 8. Contrat JSON entre le modèle et le bot

Le modèle doit répondre par **un objet JSON valide uniquement**, sans texte avant ou après.

Structure de référence du plan :

```json
{
  "message": "Texte à envoyer à l'élève",
  "etape": "Nom ou numéro de l'étape en cours",
  "notion": "Notion travaillée",
  "attend_reponse": true,
  "verifier": null,
  "graphique": null,
  "confiance": "haute",
  "action": "continuer"
}
```

Règles :
- `verifier` vaut `null` lorsqu'aucune vérification n'est nécessaire ; sinon, il contient les informations nécessaires au service de calcul.
- `graphique` vaut `null` lorsqu'aucun graphique n'est nécessaire ; sinon, il contient la fonction et l'intervalle à tracer.
- `confiance` accepte uniquement `haute`, `moyenne` ou `basse`.
- `action` accepte uniquement `continuer`, `exercice`, `fin_section`, `hors_sujet` ou `incompris`.
- Le serveur doit analyser et valider le JSON avant d'utiliser ses champs.
- Ne jamais exécuter directement du code arbitraire fourni par l'élève.
- Si la confiance est basse ou si la vérification échoue, ne pas présenter le résultat comme certain et appliquer le comportement « résultat non vérifié ».

Toute évolution du contrat JSON doit être coordonnée entre le prompt, le code du bot et les tests. Ne pas changer un seul côté.

## 9. Vérification mathématique et graphiques

- Les calculs importants doivent demander une vérification via le champ `verifier`.
- Le résultat ne doit pas être annoncé comme certain avant confirmation.
- Une vérification échouée ou impossible doit être signalée honnêtement.
- Les courbes et tableaux de variations sont produits par du code, pas par une image générée par IA.
- L'IA décrit la fonction et l'intervalle ; le service graphique trace le résultat.
- Les expressions reçues doivent être traitées de manière sûre : ne pas évaluer du code arbitraire ni ouvrir une exécution libre à partir du message d'un élève.

## 10. Bibliothèque pédagogique

- La bibliothèque est la source de référence des notions, méthodes, exercices et corrigés utilisés par le tuteur.
- Le contenu doit correspondre au programme officiel ivoirien de Terminale D.
- Produire des explications et exercices originaux ; ne pas copier les contenus protégés d'autres applications.
- Les corrigés doivent être fiables et, lorsque nécessaire, relus par un enseignant ou une personne compétente.
- Ne pas inventer une référence officielle, une notion du programme ou un corrigé manquant.
- Si une ressource est absente ou insuffisante, le signaler au lieu de combler le vide par une réponse non vérifiée.

## 11. Quotas, coûts et fonctionnement

- Le plan de code indique **5 questions gratuites par jour**.
- Le diagnostic de 5 questions fait partie du parcours prévu.
- Le code doit appliquer le quota de manière cohérente et empêcher les dépassements involontaires.
- Prévoir un plafond de dépense quotidien ; si le plafond est atteint, arrêter les appels coûteux selon le comportement prévu par le projet.
- Ne pas intégrer de paiement réel ni fixer un prix sans décision explicite.
- Mesurer les coûts réels par exercice et par élève actif avant toute décision commerciale.

Si la définition exacte d'une « question » ou le traitement du diagnostic par le quota n'est pas précisé dans les décisions à jour, ne pas inventer la règle : isoler ce point et demander une décision.

## 12. Telegram et environnement

- Le canal est un bot Telegram créé avec BotFather, via l'API Bot officielle et gratuite.
- Le jeton du bot est un secret : variable d'environnement, jamais dans le code ni dans Git. En cas de fuite, le régénérer avec BotFather.
- Identifier l'élève par son identifiant Telegram interne. Ne pas collecter le numéro de téléphone, le nom ou le pseudo sans décision explicite.
- Utiliser les boutons intégrés de Telegram pour les choix (matière, chapitre, oui/non). Les messages restent à 8 lignes maximum ; la limite technique de Telegram n'est pas un objectif.
- Photos d'exercices : les télécharger via l'API, les traiter, puis les supprimer.
- Mode de réception des messages : choisir selon l'hébergement gratuit utilisé (par exemple interrogation continue en développement, ou webhook si l'hébergement se met en veille), sans coût supplémentaire.
- WhatsApp n'est plus le canal. Une éventuelle arrivée sur WhatsApp Business Platform ne sera étudiée que sur demande explicite.

## 13. Sécurité et confidentialité

Ces règles sont obligatoires :

- Ne jamais placer de clé API, mot de passe, jeton ou secret dans le code source.
- Utiliser des variables d'environnement et fournir uniquement un fichier `.env.example` sans secret réel.
- Ne jamais envoyer au modèle de langage le nom, le pseudo, l'identifiant Telegram ou tout autre identifiant de l'élève.
- Ne collecter que les données nécessaires au fonctionnement du service.
- Recadrer les photos d'exercices si nécessaire et les supprimer après traitement, conformément au plan.
- Ne pas conserver inutilement les images ou les conversations.
- Prévoir la suppression des données d'un élève sur demande.
- Informer clairement l'élève des données enregistrées ; les autorisations nécessaires pour les élèves mineurs doivent être prises en compte avant l'ouverture.
- Ne jamais publier de données personnelles dans les journaux, les tests, les captures ou les messages d'erreur.
- Ajouter les fichiers `.env`, les journaux privés et les fichiers temporaires sensibles au `.gitignore`.

## 14. Tests et critères de qualité

Le projet doit disposer d'un jeu de référence contenant des exercices et des corrigés fiables. Le plan prévoit **10 exercices par chapitre**, rejoués après chaque modification du prompt ou du modèle.

Vérifier au minimum :
- l'exactitude des résultats mathématiques ;
- le respect de la progression étape par étape ;
- l'absence de résultat final donné trop tôt ;
- la limite de 8 lignes par message ;
- la validité du JSON ;
- le bon déclenchement des services de vérification et de graphique ;
- la gestion des erreurs et du mot-clé `erreur` ;
- l'application du quota ;
- le coût par exercice ;
- la réception et l'envoi des messages Telegram.

Ne pas déclarer une fonctionnalité terminée parce que le code compile seulement. Elle doit être testée dans le parcours réel concerné.

## 15. Méthode de développement imposée à l'agent

Travailler selon la règle :

**Une étape = un objectif = un prompt = une vérification.**

Pour chaque tâche :

1. Comprendre l'objectif demandé et repérer les fichiers concernés.
2. Examiner le code existant avant de modifier quoi que ce soit.
3. Annoncer brièvement les fichiers qui seront créés ou modifiés et pourquoi.
4. Faire uniquement les changements nécessaires à l'objectif en cours.
5. Ne pas réécrire tout le projet pour corriger un problème local.
6. Exécuter les tests ou vérifications adaptés.
7. Donner un compte rendu clair : réussi, échoué ou bloqué, avec les éléments vérifiés.
8. Attendre la validation avant de passer à une nouvelle étape lorsque le travail est organisé en étapes.

Ne pas mélanger plusieurs phases (architecture, fonctionnalités, design, déploiement) dans une seule intervention. Ne pas ajouter de fonctionnalité « tant qu'on y est ».

## 16. Qualité du code

- Privilégier un code lisible, modulaire et adapté à un projet maintenu par une petite équipe.
- Utiliser des noms explicites et une gestion d'erreurs compréhensible.
- Éviter la duplication de logique.
- Valider les entrées provenant de Telegram, du modèle et des services externes.
- Gérer les réponses absentes, invalides ou lentes des services externes.
- Ne pas masquer les erreurs avec des valeurs par défaut trompeuses.
- Garder les dépendances au minimum et expliquer toute nouvelle dépendance.
- Ne pas modifier la configuration, les scripts ou les versions des dépendances sans raison liée à la tâche.

## 17. Compte rendu attendu

À la fin de chaque intervention, fournir :

- **Objectif traité**
- **Fichiers créés ou modifiés**
- **Ce qui fonctionne**
- **Vérifications et résultats**
- **Problèmes restants ou décisions nécessaires**
- **Prochaine étape proposée** (sans l'exécuter automatiquement)

En cas de blocage, expliquer la cause exacte et proposer la correction la plus petite possible. Ne pas prétendre qu'un test a réussi s'il n'a pas été exécuté.
