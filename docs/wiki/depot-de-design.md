---
titre: Le dépôt de design
resume: Pourquoi chaque écriture est un commit Git, et ce qui se passe quand Git échoue au milieu.
groupe: Les retours
ordre: 30
alias: [dépôt de design]
---
Chaque projet a son dépôt Git, créé par le serveur avec `site.json` et les dossiers `retours/` et `notes/`. ^[serveur/src/depot.ts:133-147] Un retour est un fichier, un ticket aussi. L'histoire d'un projet se lit donc avec un simple `git log`, sans Vaevia.

Le serveur est le seul à y écrire. Il lance Git avec sa propre configuration : ni celle de la machine, ni les variables `GIT_*` de l'environnement ne s'appliquent. ^[serveur/src/depot.ts:102-108]

## Une écriture, un commit

```mermaid
sequenceDiagram
  participant P as Page ou agent
  participant F as File du projet
  participant G as Dépôt Git
  participant M as Mémoire
  P->>F: écriture + version lue
  F->>F: version et droits vérifiés
  F->>G: fichiers, git add, git commit
  G-->>F: nouveau commit
  F->>M: index mis à jour
  F-->>P: succès, puis diffusion
```

Les écritures d'un projet passent l'une après l'autre dans une file. ^[serveur/src/depot.ts:56-64] La version est vérifiée à l'intérieur de la file, juste avant d'écrire : deux requêtes simultanées ne peuvent pas passer toutes les deux. ^[serveur/src/retours.ts:242-251]

L'ordre compte. Le commit d'abord, la mémoire ensuite : si Git échoue, la mémoire n'a pas bougé et reste égale au dernier commit. ^[serveur/src/depot.ts:336-396]

## Quand Git échoue

| Situation | Ce que fait le serveur |
|---|---|
| Un autre programme tient un verrou Git | nouvel essai, après une courte pause ^[serveur/src/depot.ts:111-121] |
| Le commit échoue | les fichiers reviennent au dernier commit et la requête reçoit une erreur 503 ^[serveur/src/depot.ts:367-383; serveur/src/retours.ts:169-175] |
| La remise en état échoue aussi | plus aucune écriture dans ce projet tant qu'elle n'a pas réussi ^[serveur/src/depot.ts:309-319] |
| Git échoue **après** le commit | l'écriture est faite : le serveur relit tout et répond un succès ^[serveur/src/depot.ts:374-381] |
| La machine s'arrête brutalement | au démarrage, les verrous restés sont supprimés et les fichiers non commités effacés ^[serveur/src/depot.ts:149-159; serveur/src/depot.ts:263-281] |

Le quatrième cas est le moins évident. Répondre une erreur ferait réessayer le client, qui recevrait un conflit pour une écriture qui avait marché.

## Ce que le document prévoyait

Les [pages rédigées](pages-redigees.md) n'y sont pas : elles vivent dans le dépôt du code, à côté de ce qu'elles citent. Le premier plan prévoyait des pages modifiées sur une branche du serveur et un rôle « éditeur » ; cette partie a été écartée. Le seul verrou est la [prise d'un ticket](tickets.md). ^[docs/architecture.md:68; docs/architecture.md:88]

Ce dépôt se copie avec le reste des données : voir [[Sauvegardes]]. Ce qu'on y écrit le plus : [les retours](retours.md).
