---
titre: Le temps réel
resume: Comment une page ouverte voit les retours des autres, et cesse de les voir quand l'accès est retiré.
groupe: Les retours
ordre: 40
alias: [flux SSE, temps réel]
---
Une page ouverte garde une connexion vers le serveur (un flux SSE). Elle reçoit tous les retours du projet à l'ouverture, puis de nouveau après chaque commit. ^[serveur/src/flux.ts:1-4] La liste est envoyée entière, pas la différence : une page qui a manqué un message est de nouveau juste au suivant.

## Ce qui passe dans le flux

| Événement | Quand | Pour qui |
|---|---|---|
| `instantane` | après chaque changement d'un retour | tous ; un testeur externe ne reçoit que les siens |
| `tickets` | après chaque changement d'un ticket | l'interface de l'équipe, jamais l'hôte des pages |
| `suivi` | quand l'équipe pose un état sur une fiche | les membres, jamais un testeur |
| `demandes` | quand un traitement change d'état | l'interface de l'équipe |

Le tri se fait connexion par connexion, côté serveur : la page ne reçoit pas ce qu'elle n'a pas le droit de montrer. ^[serveur/src/flux.ts:7-10; serveur/src/flux.ts:42-68]

## Un accès retiré se voit tout de suite

Un flux peut rester ouvert des heures. Vérifier l'accès à l'ouverture ne suffit donc pas. Le serveur le revérifie avant chaque envoi et à chaque « ping », toutes les 25 secondes, et coupe la connexion dès qu'il ne vaut plus : session expirée, [jeton révoqué](appairage.md), rôle retiré. ^[serveur/src/flux.ts:1-4; serveur/src/flux.ts:18-21; serveur/src/flux.ts:80-86] Après une révocation, il n'attend pas le ping suivant. ^[serveur/src/flux.ts:70-71]

Le ping sert aussi à garder la connexion ouverte à travers les proxys, qui ferment une connexion silencieuse. ^[serveur/src/flux.ts:1-2]

## Les notifications écoutent au même endroit

Les envois vers une messagerie observent chaque diffusion, sans pouvoir la gêner : une erreur de leur côté est ignorée par le flux. ^[serveur/src/flux.ts:14-16] Le détail reste à écrire : [[Notifications]].

La diffusion part après le commit, jamais avant : voir [le dépôt de design](depot-de-design.md).
