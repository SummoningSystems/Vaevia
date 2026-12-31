# Vaevia

[English](README.md) · **Français**

**Un wiki de ton projet, auto-hébergé, où chaque élément peut recevoir des retours, et où ton agent de code traite ces retours.**

Ton agent génère le Wiki à partir des vraies données du projet (code, fichiers de données, documents, captures). L'équipe commente chaque élément dans le navigateur. L'agent lit les retours, modifie le projet, répond à chacun et republie le Wiki. Tout le travail de design et de décision est gardé dans un dépôt Git, séparé de ton code.

![Le Wiki d'un projet de démonstration : une fiche par plante, avec ses valeurs, ses tickets et ses retours](docs/images/wiki.png)

## Ce que ça apporte

- **Un Wiki fidèle au projet.** Fiches, tableaux, galeries d'écrans et schémas, construits à partir de ce que l'exporteur lit dans ton dépôt. Il montre ce qui a changé depuis la version précédente.
- **Des pages qui expliquent comment ça marche**, écrites par l'agent à partir du code. Chaque passage cite son fichier et ses lignes ; quand ce code change, la page dit qu'elle est à relire. Les contradictions entre deux sources sont montrées, et l'équipe les tranche.
- **Des retours sur chaque élément** : un commentaire, une valeur proposée, une capture collée. La réponse de l'agent arrive au même endroit, en direct.
- **Des tickets et un Kanban**, liés aux retours, aux pages du Wiki et aux commits.
- **Des points à valider** : ce que l'agent propose reste « à valider » tant qu'une personne n'a pas tranché.
- **Tout type de projet** : un jeu, une application métier, un code C++ / Qt existant, un ensemble de documents Markdown, ou un projet qui n'a pas encore de code.
- **Tout agent capable de lancer une commande** : Claude Code, Codex ou un autre. Un serveur MCP existe aussi.
- **Ton serveur, tes données** : le code reste sur le poste du développeur. Le serveur ne demande que Node et Git : aucune dépendance npm, aucun service extérieur.

| Donner un retour sur un élément | Suivre le travail |
|---|---|
| ![Tiroir de retour ouvert sur un élément, avec la réponse de l'agent](docs/images/feedback.png) | ![Kanban avec des tickets liés aux retours](docs/images/kanban.png) |

## En voir un vrai

Le Wiki de Vaevia a été fait avec Vaevia. Son agent a écrit dix pages qui expliquent comment l'outil marche, chaque passage relié aux lignes dont il vient, à côté des commandes, rôles, réglages et tables lus dans le code. **[Ouvrir la démo](https://summoningsystems.github.io/Vaevia/demo/wiki.html)** (en anglais) : elle marche dans ton navigateur, retours désactivés. C'est un seul fichier HTML, gardé dans [docs/demo](docs/demo/wiki.html). Les mêmes pages en français, à lire telles quelles : [docs/wiki](docs/wiki).

[![Une page du Wiki de Vaevia : un schéma, et des sources numérotées après chaque affirmation](docs/images/demo.png)](https://summoningsystems.github.io/Vaevia/demo/wiki.html)

L'interface, le Wiki, la CLI et la méthode de l'agent existent en français et en anglais. L'interface suit la langue du navigateur, et un bouton EN / FR permet d'en changer.

## Démarrer

### 1. Lancer le serveur

**Sous Ubuntu, pour une équipe** (22.04 ou plus) :

```sh
git clone https://github.com/SummoningSystems/Vaevia.git vaevia && cd vaevia
./installer-ubuntu.sh
```

Le script installe Docker, Compose et Git s'ils manquent, lance le serveur, puis affiche le lien qui crée le compte admin et l'adresse à donner à l'équipe. Relancé, il ne refait que ce qui manque.

**Sous Windows, sur ton propre poste :** clone ou télécharge ce dépôt, puis double-clic sur `installer.cmd`. Il demande Node 24 et Git, et propose de les installer avec `winget`. Détail : [docs/windows.md](docs/windows.md).

**Avec Docker Compose ou Node directement :** voir [serveur/README.md](serveur/README.md).

> Par défaut, l'installeur Ubuntu utilise HTTP en clair : réseau de confiance seulement. Pour du HTTPS, sur un réseau local ou sur Internet, voir [docs/acces-distant.md](docs/acces-distant.md).

**L'IP du serveur a changé ?** L'équipe ouvre la nouvelle adresse et se reconnecte ; relancer `./installer-ubuntu.sh` l'écrit dans `.env`. Les dépôts déjà branchés gardent l'ancienne dans `.outil.json` : la remplacer, puis `vaevia connect`.

### 2. Créer un projet et inviter l'équipe

Ouvre le serveur dans ton navigateur, va dans **Administration**, crée un projet, puis des liens d'invitation dans **Membres**. Personne n'a rien à installer : il suffit d'ouvrir le lien.

### 3. Brancher le dépôt du code

Ouvre ton agent dans le dépôt du code et dis-lui la phrase affichée sur l'écran du projet :

```text
Connect this repo to the feedback server <URL> (project <P>) with the vaevia CLI: run vaevia method and follow § 0 (if vaevia is missing: <URL>/vaevia).
```

Si la CLI `vaevia` manque, l'agent l'installe depuis ton serveur, d'une ligne (il faut Node 24 et Git). Tu cliques une fois sur **Autoriser** dans le navigateur. L'agent te demande ensuite ce que le Wiki doit montrer, écrit l'exporteur et publie la première version.

### 4. Travailler en boucle

1. L'équipe laisse des retours dans le Wiki.
2. Tu dis à ton agent « traite les retours ». Ou tu laisses `vaevia watch` tourner sur le poste du code, et le traitement se lance depuis l'interface web.
3. L'agent applique ce qu'il peut, répond à chaque retour, pose une question quand il hésite, et republie le Wiki.

## Mettre à jour

| Quoi | Comment |
|---|---|
| Serveur sous Ubuntu | `./installer-ubuntu.sh --update` |
| Serveur sous Windows | `git pull`, puis `installer.cmd` |
| CLI d'un poste de développeur | `vaevia update` (la CLI dit quand une version plus récente existe) |

## Documentation

| Guide | Contenu |
|---|---|
| [serveur/README.md](serveur/README.md) | Lancer le serveur, réglages, Docker Compose, routes |
| [cli/README.md](cli/README.md) | La CLI `vaevia` : commandes, configuration, codes de sortie |
| [methode/METHODE.md](methode/METHODE.md) | La méthode que suit l'agent (`vaevia method`) |
| [methode/exporteurs.md](methode/exporteurs.md) · [site/SCHEMA.md](site/SCHEMA.md) | Recettes d'exporteurs · format de `data.json` |
| [docs/acces-distant.md](docs/acces-distant.md) | HTTPS, sur Internet ou sur un réseau local |
| [docs/hors-ligne.md](docs/hors-ligne.md) | Installer sur un réseau sans Internet |
| [docs/ci/README.md](docs/ci/README.md) | Publier le Wiki depuis une CI |
| [docs/retours-depuis-une-application.md](docs/retours-depuis-une-application.md) | Envoyer un retour depuis une application ou un jeu Godot |
| [docs/architecture.md](docs/architecture.md) | Comment c'est construit, et pourquoi |
| [docs/developpement.md](docs/developpement.md) | Organisation du dépôt et tests |

## Licence

Copyright (C) 2026 Summoning Systems

Vaevia est un logiciel libre sous [licence GNU Affero General Public License, version 3](LICENSE) (AGPL-3.0-only). Tu peux l'utiliser, le modifier et le partager, y compris au travail. Si tu le distribues, ou si tu laisses d'autres personnes utiliser par le réseau une version modifiée, tu dois leur donner le code source de ta version sous la même licence. Il est fourni sans aucune garantie.
