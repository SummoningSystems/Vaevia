# Mettre le serveur en ligne pour l'équipe (étape 3.7, A2)

[English](acces-distant.en.md)

Par défaut, le serveur n'écoute que sur la machine qui le fait tourner. `-Reseau` (installeur Windows) ou `WDD_PORT_PUBLIE` (Docker) l'ouvrent au réseau, mais en HTTP clair : liens d'invitation et cookies de session passent alors en clair. Pour une équipe qui ne partage pas un bureau, il faut du HTTPS devant le serveur. C'est ce que fait cette page, avec Caddy, un mandataire HTTPS en un seul binaire, ajouté à Docker Compose.

## Ce qu'il faut

- **Une machine qui fait tourner Docker**, avec les ports 80 et 443 ouverts vers elle. Sous Ubuntu : `sudo apt install docker.io docker-compose-v2 git`, puis `git clone` de ce dépôt et les étapes ci-dessous depuis sa racine.
- **Deux noms qui pointent vers cette machine** :
  - un pour l'administration (`WDD_DOMAINE`, par ex. `retours.exemple.fr`) ;
  - un pour les Wikis (`WDD_DOMAINE_PAGES`, par ex. `retours-pages.exemple`).

  De préférence, ce sont deux domaines différents, pas un sous-domaine : voir `serveur/README.md`, « Isolement des pages ». Le Wiki d'un projet contient du contenu envoyé par les agents, et il ne doit pas tourner sur l'origine de l'administration.
- **Sur Internet :** rien d'autre. Caddy obtient et renouvelle seul les certificats (Let's Encrypt).
- **Sur un réseau isolé :** une autorité interne (voir plus bas), et des noms résolus par le DNS interne ou par le fichier `hosts` de chaque poste.

Sur Ubuntu, `./installer-ubuntu.sh --mode internal` (réseau local) ou `--mode internet` fait toutes les étapes ci-dessous (et installe Docker) : voir le README, « Installer le serveur d'équipe sur Ubuntu ». Les étapes restent utiles pour une autre machine ou pour comprendre ce qu'il règle.

## Étapes

1. Dans `.env` (copie de `.env.exemple`), régler les domaines :

   ```sh
   WDD_DOMAINE=retours.exemple.fr
   WDD_DOMAINE_PAGES=retours-pages.exemple
   # Réseau isolé seulement :
   # WDD_CADDYFILE=Caddyfile.interne
   ```

   `WDD_URL`, `WDD_URL_PAGES` et `WDD_HTTPS=1` sont posés par `docker-compose.https.yml` à partir de ces deux noms : ne pas les remplir à la main. Laisser `WDD_PORT_PUBLIE` à `127.0.0.1:8080` : le serveur reste joignable par Caddy et par la machine elle-même seulement.

2. Lancer :

   ```sh
   docker compose -f docker-compose.yml -f docker-compose.https.yml up -d
   ```

3. Ouvrir `https://<WDD_DOMAINE>/`. Au premier démarrage, le lien du compte admin est dans le conteneur :

   ```sh
   docker compose exec wdd cat /donnees/lien-admin.txt
   ```

4. **Pour un poste de développeur :** `vaevia connect` avec `https://<WDD_DOMAINE>`. La phrase de branchement de l'écran du projet donne déjà la bonne adresse.

## Réseau isolé (sans Internet)

`WDD_CADDYFILE=Caddyfile.interne` fait signer les certificats par l'autorité interne de Caddy (`tls internal`), sans aucun appel sortant. Son certificat racine est à installer sur chaque poste de l'équipe, dans le magasin des autorités de confiance :

```sh
docker compose -f docker-compose.yml -f docker-compose.https.yml exec caddy cat /data/caddy/pki/authorities/local/root.crt > racine-caddy.crt
```

Sur chaque poste de l'équipe :

- **Navigateurs** : ils lisent le magasin du système. Windows : `certutil -user -addstore Root racine-caddy.crt` (ou double-clic sur le fichier, « Installer le certificat », magasin « Autorités de certification racines de confiance »). Firefox a son propre magasin (Paramètres, Certificats).
- **CLI `vaevia` et agents** : Node ne lit pas ce magasin. Poser `NODE_EXTRA_CA_CERTS` sur le chemin du fichier, puis rouvrir le terminal et l'agent. Windows : `setx NODE_EXTRA_CA_CERTS C:\Outils\racine-caddy.crt` ; Linux, macOS : `export NODE_EXTRA_CA_CERTS=~/racine-caddy.crt` dans le profil du shell. Sans cela, `vaevia connect` échoue sur une erreur de certificat.

Ce fichier n'est pas secret : c'est la clé privée qui l'est, et elle reste dans le volume `wdd-caddy`. Pour un réseau qui a déjà sa propre autorité, remplacer `tls internal` par les chemins de son certificat et de sa clé (directive `tls <cert> <clé>` de Caddy). Les notifications vers une messagerie interne demandent en plus `WDD_NOTIF_LOCALES=1`.

## Ce qu'il faut savoir avant d'ouvrir

- **Les liens d'invitation et d'entrée deviennent joignables depuis Internet.** Un lien d'invitation vaut 7 jours au plus, une fois. Le lien d'entrée sur l'hôte des pages vaut 60 s, une fois, et n'est pas lié au navigateur (écart 27 de l'étape 3). Envoyer les invitations par un canal privé.
- **Sauvegardes.** Activer la sauvegarde (Administration → Sauvegarde ; volume `wdd-sauvegardes`), et sauvegarder aussi le volume `wdd-caddy` (certificats, autorité interne). Une sauvegarde se garde comme un secret : les jetons et les sessions y sont hachés, mais le secret du webhook de la forge et l'adresse de la messagerie y sont en clair. Si une copie se perd, renouveler ces deux-là. Pour restaurer sous Docker, le serveur doit être arrêté :

  ```sh
  docker compose stop wdd
  docker compose run --rm wdd node serveur/src/restaurer.ts /sauvegardes/sauvegarde-AAAAMMJJ-HHMMSS
  docker compose start wdd
  ```

  `/donnees` est un point de montage, qui ne peut pas être renommé. Les anciennes données sont donc gardées dans `/donnees/.avant-restauration-<date>`, dans le même volume.
- **Version de Caddy.** Elle est figée (`caddy:2.8.4`). La changer est une décision : lire ses notes de version.
- **Sans Docker.** Un Caddy installé à la main, sous Windows ou Linux, avec le même `Caddyfile` marche aussi :
  - remplacer `wdd:8080` par `127.0.0.1:8080` ;
  - lancer le serveur avec `WDD_URL`, `WDD_URL_PAGES` et `WDD_HTTPS=1`.

## Ce qui est vérifié, et ce qui ne l'est pas

- **Vérifié le 27/11/2026, sur le Docker d'un poste Windows (moteur Linux)** : les deux `Caddyfile` sont valides pour Caddy 2.8.4 (`caddy validate`). Avec `Caddyfile.interne`, la pile complète démarre, et un client Node qui a `NODE_EXTRA_CA_CERTS` sur la racine exportée vérifie le certificat : l'administration répond 200, l'hôte des pages 401 sans session, et le HTTP renvoie vers le HTTPS (308). Les suites du serveur et de la CLI passent aussi sous Linux (image `node:24`). `installer-ubuntu.sh` a été rejoué de bout en bout dans une Ubuntu 24.04 neuve branchée sur ce Docker : paquets, réglages, image, Caddy interne, certificat exporté (vérifié par Node), relance sans effet, passage en mode http et retour, arrêt, relance.
- **Vérifié le 27/11/2026, mode `http` (défaut d'`installer-ubuntu.sh`) et CLI servie par le serveur** : installation neuve dans une Ubuntu 24.04 (utilisateur avec sudo), adresse `http://<IP>:<port>` ; depuis un poste Linux (image `node:24`) et depuis Windows (cmd, PowerShell 5.1 et 7), la ligne de `<URL>/vaevia` installe la CLI, qui trouve sa méthode. Le scénario Edge du Wiki passe en entier sur un nom autre que localhost, en contexte non sécurisé comme sur une IP du réseau (149 vérifications ; la copie de lien demande un vrai clic). Microsoft Defender laisse passer la ligne Node ; il bloquait « powershell … irm … | iex » (Trojan:Win32/Commando.B!ml), d'où le choix de Node.
- **Pas encore essayé** : un certificat Let's Encrypt réel, un vrai serveur Ubuntu (ni 22.04), un poste Windows avec la racine installée dans son magasin, le vrai PATH de l'utilisateur Windows (les tests passent par une clé de registre d'essai), un autre antivirus que Defender, et un vrai agent qui branche un dépôt sur un poste sans la CLI.
