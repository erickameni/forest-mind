# Mettre FOREST-MIND en ligne sur Render (gratuit) et y accéder à distance

Durée : 20 minutes environ. Il faut : un ordinateur avec Internet, une adresse e-mail, ce paquet décompressé.
Rien à installer : FOREST-MIND n'utilise que la bibliothèque standard de Python.

Résultat : une adresse du type `https://forest-mind-xxxx.onrender.com`
- l'application mobile : `https://forest-mind-xxxx.onrender.com/`
- le tableau de bord : `https://forest-mind-xxxx.onrender.com/dashboard`

accessibles depuis n'importe quel téléphone ou ordinateur connecté à Internet, en https (GPS, caméra et installation fonctionnent).

---

## Étape 1. Préparer les fichiers (2 min)

1. Décompresser `FOREST-MIND_Prototype.zip` (clic droit › Extraire tout).
2. Ouvrir le dossier `forest-mind`. Il doit contenir directement : `server.py`, `render.yaml`, `requirements.txt`, `passenger_wsgi.py`, les dossiers `static`, `seed`, `data`, etc.

## Étape 2. Mettre le code sur GitHub (7 min)

1. Aller sur https://github.com et créer un compte gratuit (ou se connecter).
2. En haut à droite : **+** › **New repository**.
   - Repository name : `forest-mind`
   - Public (plus simple ; les données sont synthétiques) ou Private
   - Ne rien cocher d'autre › **Create repository**.
3. Sur la page du dépôt vide, cliquer le lien **uploading an existing file**.
4. Dans l'explorateur Windows, ouvrir le dossier `forest-mind`, sélectionner **tout son contenu** (Ctrl+A) et le glisser dans la page GitHub.
   Important : glisser le *contenu* du dossier, pas le dossier lui-même. `server.py` doit être à la racine du dépôt.
5. Attendre la fin du chargement, puis **Commit changes**.
6. Vérifier : la page du dépôt affiche `server.py` et `render.yaml` dès la première liste de fichiers.

## Étape 3. Créer le service sur Render (5 min)

1. Aller sur https://render.com › **Get Started** › **GitHub** pour se connecter avec le compte GitHub. Autoriser Render à accéder au dépôt `forest-mind`.
2. Dans le tableau de bord Render : **New +** › **Web Service**.
3. Choisir le dépôt `forest-mind` › **Connect**.
4. Remplir :

| Champ | Valeur |
|---|---|
| Name | `forest-mind` |
| Region | Frankfurt (EU Central), la plus proche du Cameroun |
| Branch | `main` |
| Root Directory | laisser vide |
| Runtime / Language | `Python 3` |
| Build Command | `pip install -r requirements.txt` |
| Start Command | `python server.py --host 0.0.0.0 --port $PORT` |
| Instance Type | **Free** |

5. **Deploy Web Service** (ou **Create Web Service**).
6. Attendre 2 à 4 minutes. L'onglet **Logs** doit afficher `FOREST-MIND Cameroun - serveur de démonstration` puis `Your service is live`.

Variante en un clic : **New +** › **Blueprint** › choisir le dépôt. Render lit le fichier `render.yaml` fourni et remplit tous les champs ci-dessus.

## Étape 4. Ouvrir l'application à distance (3 min)

1. En haut de la page du service, Render affiche l'adresse en violet, par exemple `https://forest-mind-ab12.onrender.com`. **Cliquer dessus** plutôt que la taper.
2. **Tableau de bord** : ajouter `/dashboard` à la fin de l'adresse. Cliquer **Charger le jeu synthétique (240 fiches)** pour remplir la carte et les graphiques.
3. **Téléphone** : ouvrir l'adresse dans Chrome (ou scanner le QR affiché sur le tableau de bord), puis menu ⋮ › **Ajouter à l'écran d'accueil**. L'icône FOREST-MIND apparaît comme une application.
4. Saisir un arbre complet : essence, nom scientifique, diamètre, hauteur, défauts, gravité, position GPS, photo, observation › **Enregistrer la fiche**.
5. Sur le tableau de bord, la fiche apparaît dans « Dernières fiches reçues ». **Cliquer sur la ligne** : la fiche complète s'ouvre (photo, observation, position GPS avec lien vers la carte, défauts, classe, conseils, historique).

N'importe qui ayant l'adresse peut l'ouvrir : collègues, jury, encadreur.

## Étape 5. Mettre à jour plus tard

Sur GitHub, ouvrir le dépôt › **Add file** › **Upload files** › glisser les fichiers modifiés › **Commit changes**. Render redéploie automatiquement en 2 à 3 minutes.

---

## Ce qu'il faut savoir sur l'offre gratuite

- **Mise en veille** : sans visite pendant 15 minutes, le service s'endort ; la visite suivante le réveille en une minute environ. Le jour de la démonstration, ouvrir l'adresse 2 minutes avant.
- **Base effacée au réveil** : sur l'offre gratuite, le disque est vidé à chaque redémarrage ou mise en veille.
  FOREST-MIND le gère : chaque téléphone garde ses fiches et **les renvoie automatiquement** dès qu'il voit que la base du serveur est nouvelle. Il suffit d'ouvrir l'application sur le téléphone. Le jeu synthétique se recharge d'un clic sur le tableau de bord.
  Pensez à **Exporter CSV** après une séance de saisie réelle.
- **Protéger les boutons du gestionnaire** : dans Render › service › **Environment** › **Add Environment Variable** : `FM_CLE_ADMIN` = un mot de passe › **Save changes**. Le tableau de bord demandera ce mot de passe pour importer, réinitialiser ou valider. La saisie sur les téléphones n'est pas concernée.

## En cas de problème

| Symptôme | Cause | Solution |
|---|---|---|
| `ERR_CONNECTION_RESET` dans le navigateur | Adresse mal tapée, ou réseau (Wi-Fi de l'établissement, antivirus, VPN) qui bloque `onrender.com` | Cliquer l'adresse depuis Render ; essayer en données mobiles ; essayer un autre réseau |
| Logs : `can't open file 'server.py'` | Les fichiers sont dans un sous-dossier du dépôt | Mettre `forest-mind` dans **Root Directory** (Settings), ou remonter les fichiers à la racine |
| Logs : `No open ports detected` | Mauvaise Start Command | `python server.py --host 0.0.0.0 --port $PORT` exactement |
| Page qui charge une minute | Service en veille | Normal : attendre, puis actualiser |
| Tableau de bord vide | Base neuve après réveil | Ouvrir l'application sur le téléphone (renvoi automatique) ; ou Charger le jeu synthétique |
| Ancienne interface sur le téléphone | Cache du téléphone | Fermer et rouvrir l'application avec réseau ; au besoin Chrome › Paramètres › Effacer les données du site |
