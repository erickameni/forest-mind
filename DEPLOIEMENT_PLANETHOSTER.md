# Mettre FOREST-MIND en ligne chez PlanetHoster

FOREST-MIND n'utilise que la bibliothèque standard de Python : **rien à installer avec pip**. L'hébergement Python de PlanetHoster (panneau N0C) lance l'application avec Passenger, à partir du fichier `passenger_wsgi.py` fourni.

Résultat attendu :
- application mobile : `https://forestmind.votre-domaine.com/`
- tableau de bord : `https://forestmind.votre-domaine.com/dashboard`

L'application doit être à la **racine** d'un domaine ou d'un sous-domaine, pas dans un sous-dossier comme `votre-domaine.com/forest`. Un sous-domaine dédié est le plus simple.

## 1. Créer le sous-domaine et le certificat https (5 min)

1. Se connecter au panneau **N0C** de PlanetHoster.
2. Section **Domaines** → **Sous-domaines** : créer `forestmind` sur votre domaine (exemple : `forestmind.votre-domaine.com`).
3. Section **SSL/TLS** (ou **Sécurité**) : vérifier qu'un certificat Let's Encrypt couvre le sous-domaine ; sinon, le générer. Le https est indispensable pour le GPS, la caméra (scan QR) et l'installation de l'application sur le téléphone.

## 2. Créer l'application Python (5 min)

Dans N0C, menu **Langages** → **Python** → **Créer** (les libellés peuvent varier légèrement selon la version du panneau). Remplir :

| Champ | Valeur |
|---|---|
| Version de Python | la plus récente proposée (3.8 minimum) |
| Racine de l'application | `forest-mind` (dossier créé dans votre compte, hors de `public_html`) |
| Domaine / URL de l'application | `forestmind.votre-domaine.com`, chemin vide (racine) |
| Fichier de démarrage | `passenger_wsgi.py` |
| Point d'entrée | `application` |

Valider. Le panneau crée le dossier et un fichier `passenger_wsgi.py` d'exemple, qui sera remplacé à l'étape suivante.

## 3. Envoyer les fichiers (5 min)

1. Ouvrir le **Gestionnaire de fichiers** de N0C et aller dans le dossier `forest-mind`.
2. Téléverser `FOREST-MIND_Prototype.zip`, puis **Extraire**.
3. Si l'extraction crée un sous-dossier `forest-mind/forest-mind`, déplacer son contenu d'un niveau vers le haut. À la fin, le dossier `forest-mind` doit contenir directement :
   `passenger_wsgi.py`, `server.py`, `static/`, `seed/`, `data/`, `requirements.txt`.
4. Accepter le remplacement du `passenger_wsgi.py` d'exemple.

Variante : envoyer les mêmes fichiers par FTP (FileZilla) avec les identifiants FTP du panneau.

## 4. Démarrer et tester (2 min)

1. Retour dans **Langages** → **Python** : cliquer **Redémarrer** sur l'application.
2. Ouvrir `https://forestmind.votre-domaine.com/dashboard` sur l'ordinateur.
3. Cliquer **Charger le jeu synthétique (240 fiches)** : la carte, les graphiques et le tableau se remplissent.
4. Sur un téléphone Android, ouvrir `https://forestmind.votre-domaine.com/` dans Chrome (ou scanner le QR du tableau de bord), puis menu ⋮ → **Ajouter à l'écran d'accueil**.
5. Saisir un arbre avec ses défauts : il apparaît sur le tableau de bord en quelques secondes.

## 5. Protéger les boutons du gestionnaire (recommandé)

En ligne, n'importe qui connaissant l'adresse pourrait cliquer **Réinitialiser**. Pour l'éviter :
1. Dans le dossier `forest-mind`, créer un fichier `cle_admin.txt` contenant un mot de passe sur une seule ligne.
2. Redémarrer l'application.

Le tableau de bord demandera alors cette clé, une fois par session, pour importer le jeu synthétique, réinitialiser ou valider une alerte. La saisie sur les téléphones n'est pas concernée.

## 6. Mettre à jour

Remplacer les fichiers modifiés dans `forest-mind`, puis cliquer **Redémarrer**. Passenger garde l'ancienne version en mémoire tant qu'on ne redémarre pas. Ne pas écraser le dossier `data/` : il contient la base `forest_mind.db` avec les fiches reçues.

Sur les téléphones, l'interface se met à jour à la prochaine ouverture avec réseau.

## 7. En cas de problème

| Symptôme | Cause probable | Solution |
|---|---|---|
| Page « It works! » ou page Python d'exemple | Le `passenger_wsgi.py` d'exemple est encore en place | Remplacer par celui du zip, puis Redémarrer |
| Erreur 500 / « Web application could not be started » | Fichiers dans un sous-dossier, ou version de Python < 3.8 | Vérifier que `server.py` est à côté de `passenger_wsgi.py` ; choisir Python 3.8+ ; consulter le journal de l'application dans N0C |
| Le tableau de bord s'ouvre mais reste vide | Base pas encore remplie | Cliquer « Charger le jeu synthétique » |
| « Clé incorrecte » | Mauvaise clé, ou espaces dans `cle_admin.txt` | Corriger le fichier puis Redémarrer |
| GPS ou scan QR refusés | Adresse en http | Ouvrir l'adresse en **https** (étape 1) |
| Les modifications n'apparaissent pas | Application non redémarrée | Cliquer Redémarrer |
| Accès lent au premier chargement | Passenger démarre l'application à la première visite | Normal : ouvrir le tableau de bord quelques minutes avant la démonstration |

## 8. Test en local avant l'envoi (facultatif)

Sur l'ordinateur, dans le dossier `forest-mind` : `python server.py`, puis ouvrir `http://localhost:8000/dashboard`. C'est le même code que celui qui tourne chez PlanetHoster.

## Limites de cette mise en ligne

C'est un prototype de démonstration : pas de comptes utilisateurs pour les agents, et la base est un simple fichier SQLite. Pour un pilote réel : comptes et mots de passe, sauvegardes régulières du dossier `data/`, et une base PostgreSQL/PostGIS.
