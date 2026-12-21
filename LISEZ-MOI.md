# FOREST-MIND Cameroun – prototype de démonstration

Ce prototype a deux parties :

- **une application mobile** à ouvrir dans le navigateur Chrome d'un téléphone Android. Elle s'installe sur l'écran d'accueil et fonctionne sans réseau. Elle permet la saisie, le GPS, la photo, le QR, le cycle de vie, les alertes et la synchronisation ;
- **un serveur et un tableau de bord** qui tournent sur un ordinateur portable ou chez un hébergeur web. Ils affichent la carte, les indicateurs, les défauts observés, la classe des fûts, les alertes à valider, le journal de synchronisation et l'export CSV.

Deux façons de l'utiliser :
- **en local** (sections 1 à 5) : aucune connexion Internet n'est nécessaire, il suffit d'un ordinateur et de téléphones sur le même réseau Wi-Fi ;
- **en ligne sur Render (gratuit)** : voir le guide pas à pas `DEPLOIEMENT_RENDER.md` ;
- **en ligne chez PlanetHoster** (ou tout hébergeur Python compatible Passenger) : voir le guide `DEPLOIEMENT_PLANETHOSTER.md`. L'adresse est alors en https, ce qui active le GPS, la caméra et l'installation sans aucun réglage de Chrome.

## 1. Préparer l'ordinateur (une seule fois)

1. Installer **Python 3.8 ou plus récent** depuis python.org. Sous Windows, cocher « Add python.exe to PATH » pendant l'installation. Rien d'autre à installer : le serveur n'utilise que la bibliothèque standard.
2. Copier le dossier `forest-mind` sur l'ordinateur.

## 2. Démarrer

- **Windows** : double-cliquer sur `DEMARRER_FOREST_MIND.bat`.
- **macOS / Linux** : `./demarrer.sh`, ou `python3 server.py`.

La fenêtre affiche les adresses à utiliser, par exemple :

```
Sur cet ordinateur :  application  http://localhost:8000/   tableau de bord  http://localhost:8000/dashboard
Depuis un téléphone sur le même Wi-Fi :  http://192.168.43.120:8000/
```

Au premier lancement, Windows demande d'autoriser Python sur le réseau : choisir **Autoriser** pour les **réseaux privés**. Sans cette autorisation, les téléphones ne voient pas le serveur.

Ouvrir le **tableau de bord** sur l'ordinateur (`http://localhost:8000/dashboard`) et le projeter. Il affiche un QR code qui ouvre l'application sur un téléphone.

## 3. Connecter les téléphones

1. Mettre l'ordinateur et les téléphones sur le même Wi-Fi. Le plus simple : activer le point d'accès d'un téléphone et y connecter l'ordinateur et les autres téléphones.
2. Sur chaque téléphone Android, dans **Chrome**, ouvrir l'adresse affichée, par exemple `http://192.168.43.120:8000`, ou scanner le QR du tableau de bord.
3. **Réglage indispensable pour le GPS, la caméra et le fonctionnement hors ligne.** Sur une adresse `http://` d'un réseau local, Chrome bloque ces trois fonctions par sécurité. On les autorise pour la démonstration :
   - taper `chrome://flags` dans la barre d'adresse ;
   - chercher **« Insecure origins treated as secure »** ;
   - coller l'adresse du serveur (`http://192.168.43.120:8000`), passer le réglage sur **Enabled** ;
   - toucher **Relaunch**.
4. Rouvrir l'application, puis menu ⋮ → **Ajouter à l'écran d'accueil**. FOREST-MIND s'ouvre alors comme une application, même sans réseau.

Sans ce réglage, l'application fonctionne quand même : saisie, synchronisation, alertes, cycle de vie, QR affiché et recherche par code. Le GPS est alors remplacé par le bouton **Position de démonstration**, et le scan par la saisie du code.

**Attention :** si l'adresse IP de l'ordinateur change, par exemple sur un autre Wi-Fi, il faut refaire le réglage avec la nouvelle adresse.

## 4. Scénario de démonstration (5 minutes)

C'est le parcours du poster : **saisie hors ligne › synchronisation › carte › alerte › rapport**.

1. **Préparer.** Sur le tableau de bord, cliquer **Charger le jeu synthétique (240 fiches)**. La carte, les indicateurs et les 9 alertes de la preuve de concept apparaissent.
2. **Saisie hors ligne.** Sur le téléphone, dans l'onglet Synchro, cocher **Simuler une coupure réseau**. Le bandeau passe à « Coupure simulée ». On peut aussi activer le mode avion : le résultat est le même. Saisir un arbre : essence, diamètre, hauteur, **Relever la position**, photo. Le volume se calcule en direct. La fiche est enregistrée sur le téléphone, avec son QR.
3. **Alerte expliquée.** Saisir un Iroko de 456 cm de diamètre. L'alerte **R1** s'affiche avec son explication.
   **Modifier un arbre.** Ouvrir une fiche, puis « Modifier les attributs de l'arbre » : cocher par exemple « Attaque d'insectes ». La classe et les conseils se mettent à jour, et la nouvelle version part au serveur.
   **Défauts de l'arbre.** Sur un Moabi, toucher « Cavité ou pourriture » et « Déformation de la base » puis « Contreforts très développés ». La classe du fût passe à C et les conseils s'affichent (par exemple : mesurer le diamètre au-dessus des contreforts).
4. **Synchronisation.** Décocher la coupure. Le téléphone détecte le retour du réseau et envoie tout automatiquement : les fiches apparaissent sur le tableau de bord en quelques secondes. Cliquer **Renvoyer le dernier lot** : le serveur rejette les doublons, et le journal le montre.
5. **Cycle de vie.** Ouvrir une fiche, puis **Passer à : Suivi**, et ainsi de suite. Une étape ne peut pas être sautée.
6. **Suivi par QR.** Onglet Suivi QR : scanner l'étiquette affichée sur un autre téléphone ou imprimée. La fiche s'ouvre.
7. **Décision et rapport.** Sur le tableau de bord, **Valider** une alerte : la fiche entre dans les totaux. Puis **Exporter CSV** : le fichier s'ouvre dans Excel.

**Astuce en salle :** le GPS est peu précis à l'intérieur. Utiliser **Position de démonstration**, ou créer une parcelle **DEMO** autour de la salle depuis l'onglet Synchro (bouton « Créer une parcelle DEMO ici »). Ainsi, les points saisis tombent dans la parcelle et ne déclenchent pas l'alerte R3.

## 5. Plan de secours

- **Pas de Wi-Fi ?** Tout fonctionne sur l'ordinateur seul. Ouvrir `http://localhost:8000` dans Chrome, puis F12 → icône téléphone pour afficher l'application au format mobile. Sur `localhost`, le GPS de l'ordinateur et le mode hors ligne sont autorisés sans réglage.
- **Le port 8000 est occupé ?** Lancer `python server.py --port 8080`.
- **Remettre à zéro avant le jury :** bouton **Réinitialiser** du tableau de bord. Sur le téléphone : onglet Synchro → Changer d'agent. Pour effacer aussi les fiches locales : paramètres Chrome → Paramètres des sites → effacer les données du site.

## 6. Ce que fait le prototype

| Fonction | Où | Détail |
|---|---|---|
| Collecte hors ligne | Téléphone | Base locale IndexedDB, interface mise en cache (service worker), installable |
| GPS, photo, QR | Téléphone | Précision affichée, photo compressée (environ 60 ko), QR unique par fiche (`FM-P2-3A7F21`) |
| Cycle de vie | Téléphone | 5 statuts, passage seulement à l'étape suivante, version et historique horodatés |
| Règles R1 à R4 | Téléphone et serveur | R1 diamètre, R2 statut, R3 position, R4 doublon ; chaque alerte est expliquée |
| Synchronisation idempotente | Serveur | Identifiant unique + version : nouvelle fiche insérée, version plus récente mise à jour, sinon doublon rejeté |
| Nom scientifique | Téléphone et serveur | Rempli automatiquement selon l'essence (13 essences du référentiel), modifiable ; « Autre essence » pour saisir nom commun et nom scientifique |
| Défauts de l'arbre | Téléphone et serveur | Fissure du tronc, cavité ou pourriture, nœuds, écorce endommagée, attaque d'insectes, déformation de la base (contreforts très développés ou base du tronc déformée), gravité d'ensemble |
| Classe indicative du fût | Téléphone et serveur | A sans défaut, B défauts mineurs (nœuds, écorce, contreforts), C défaut majeur (fissure, cavité, insectes, base déformée) ou gravité forte |
| Conseils (FOREST-AI) | Téléphone | Un conseil lisible par défaut coché ; il n'est jamais imposé |
| Fiche complète (tableau de bord) | Ordinateur | Un clic sur une fiche reçue ouvre tout ce que l'agent a saisi : essence, nom scientifique, parcelle, diamètre, hauteur, volume, position GPS et précision (lien vers la carte), photo, observation, défauts, gravité, classe, conseils, alertes, historique |
| Renvoi automatique | Téléphone | Si la base du serveur est neuve (redémarrage chez un hébergeur gratuit), le téléphone renvoie toutes ses fiches |
| Modification des attributs | Téléphone | Sur la fiche d'un arbre déjà enregistré, bouton « Modifier les attributs de l'arbre » : nom scientifique, diamètre, hauteur, défauts, gravité, observation. Nouvelle version horodatée, renvoyée au serveur |
| Tableau de bord | Ordinateur | Carte, indicateurs, volumes validés, défauts observés, classes de fûts, fiches par essence, alertes à valider, journal, export CSV, QR de connexion |

Fichiers :
- `server.py` : serveur, base SQLite et règles ;
- `passenger_wsgi.py` : point d'entrée pour l'hébergement web (PlanetHoster, cPanel) ;
- `render.yaml` : configuration Render ; `DEPLOIEMENT_RENDER.md` : guide de mise en ligne sur Render ;
- `DEPLOIEMENT_PLANETHOSTER.md` : guide de mise en ligne ;
- `static/app/` : application mobile ;
- `static/dashboard/` : tableau de bord ;
- `seed/` : jeu synthétique de la preuve de concept ;
- `data/` : base créée au premier lancement.

**Limites du prototype :**
- c'est une démonstration : pas d'authentification, ni de chiffrement, ni de sauvegarde ;
- les volumes utilisent la formule du fût avec des coefficients de forme indicatifs ;
- les plages de diamètre et la règle des classes A, B, C sont des valeurs de démonstration, à remplacer par la grille de classement retenue pour le pilote ;
- les défauts du jeu synthétique sont tirés au hasard (de façon reproductible) pour la démonstration ;
- les parcelles P1 à P3 sont fictives.

Avant un pilote réel, il faudra ajouter les comptes utilisateurs, un hébergement en HTTPS et les vraies limites des parcelles.

Bibliothèque tierce : `qrcode.js` (Kazuhiko Arase, licence MIT).
