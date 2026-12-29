---
titre: Vue d'ensemble
resume: Ce que fait Vaevia, les trois morceaux qui le composent, et par où lire ces pages.
groupe: Départ
ordre: 10
alias: [Architecture]
---
Vaevia produit un Wiki à partir des vraies données d'un projet et laisse l'équipe écrire un retour sur chaque élément. Un agent de code lit ces retours, modifie le projet, répond dans chaque retour et publie une nouvelle version du Wiki. ^[docs/architecture.md:9]

Le code du projet ne va jamais sur le serveur. L'agent travaille sur le poste où se trouve le code, parce que l'exporteur appelle les vraies fonctions du projet, et il n'envoie que ses sorties. ^[docs/architecture.md:54-56]

## Les trois morceaux

```mermaid
flowchart LR
  subgraph poste[Poste du code]
    agent[Agent de code]
    cli[CLI vaevia]
    exp[Exporteur du projet]
  end
  subgraph serveur[Serveur]
    api[API HTTP]
    git[(Dépôt de design)]
    base[(outil.sqlite)]
    build[build.js]
  end
  equipe[Navigateur de l'équipe]
  agent --> cli
  cli -->|lance| exp
  cli -->|données, réponses| api
  api --> git
  api --> base
  api -->|lance| build
  equipe -->|retours| api
  api -.->|temps réel| equipe
```

| Morceau | Où il tourne | Ce qu'il fait |
|---|---|---|
| Serveur (`serveur/src`) | une machine de l'équipe | garde les retours, vérifie les droits, construit et sert le Wiki |
| CLI (`cli`) | le poste du code | publie, lit les retours, envoie les réponses |
| Gabarit (`site`) | lancé par le serveur | transforme `data.json` en une page HTML |

Au démarrage, le serveur prend un verrou sur son dossier de données, ouvre la base, puis relit chaque dépôt de design : c'est le dépôt qui fait foi, la mémoire n'en est qu'une copie. Un dépôt illisible est ignoré et signalé au journal ; les autres projets démarrent quand même. ^[serveur/src/principal.ts:35-71]

## Où vit chaque chose

| Donnée | Rangée dans | Pourquoi là |
|---|---|---|
| Retours, tickets, notes, suivi | [le dépôt de design](depot-de-design.md), un dépôt Git par projet | l'histoire des décisions se relit commit par commit |
| Comptes, sessions, jetons, demandes | `outil.sqlite` | un secret ou un état d'exploitation n'a rien à faire dans Git |
| `data.json` et pages construites | `builds/<n>/`, à côté du dépôt | tout se reconstruit, et prend de la place |

Les deux premières lignes sont un choix écrit en tête de la base ; la troisième, en tête des builds. ^[serveur/src/base.ts:1-5; serveur/src/builds.ts:1-4]

## Par où lire

- Pour comprendre l'usage : [le parcours d'un retour](retours.md), puis [les tickets](tickets.md).
- Pour comprendre le Wiki : [de la publication à la page](publication.md) et [les pages rédigées](pages-redigees.md), comme celle-ci.
- Pour la sécurité : [comptes et sessions](comptes-sessions.md), puis [brancher un poste](appairage.md).
- Pour l'agent qui travaille seul : [la veille](veille.md).
