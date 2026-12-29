---
titre: Les tickets
resume: Regrouper des retours en un travail, le prendre, et pourquoi un agent ne le ferme jamais.
groupe: Les agents
ordre: 90
alias: [ticket]
---
Un ticket regroupe des retours qui forment un même travail. C'est un fichier du [dépôt de design](depot-de-design.md), avec son preneur, ses critères et les commits qui s'y rattachent. ^[docs/architecture.md:105; serveur/src/tickets.ts:1-4]

## Le cycle

```mermaid
flowchart LR
  a[à faire] -->|prendre| p[pris]
  p -->|revue| r[en revue]
  r -->|renvoyer| p
  p -->|rendre| a
  p -->|fermer| f[fait]
  r -->|fermer| f
  f -->|rouvrir| a
```

Une seule fonction change le statut ou le preneur d'un ticket. Toutes les routes passent par elle, ce qui garde les règles au même endroit. ^[serveur/src/tickets.ts:73-113]

- **Prendre** un ticket déjà tenu est refusé. Un mainteneur peut forcer, personne d'autre. ^[serveur/src/tickets.ts:79-85]
- **Rendre** marche aussi depuis « en revue », pour le preneur ou un mainteneur. ^[serveur/src/tickets.ts:86-90]
- **Fermer** est un geste humain. Le refus tombe avant même la question du rôle : un jeton au rôle mainteneur ne ferme pas non plus. ^[serveur/src/tickets.ts:101-107]
- **Rouvrir** est réservé aux mainteneurs. ^[serveur/src/tickets.ts:108-111]

La fermeture écrit le ticket et ses retours dans un seul commit. Une panne ne peut donc pas laisser un ticket fait avec ses [retours](retours.md) encore ouverts. ^[serveur/src/tickets.ts:1-4]

## Les commits s'attachent seuls

La forge du code peut prévenir Vaevia à chaque push. Un « T-12 » dans le message d'un commit l'attache au ticket T-12. « fixes T-12 » ne fait rien de plus : le message d'un commit est une donnée, pas un ordre. ^[serveur/src/forge.ts:1-4]

## Côté agent

La méthode demande de [prendre](#commandes--tickets-take) avant de travailler et de [rendre](#commandes--tickets-release) en cas d'arrêt. ^[methode/METHODE.md:374] Un agent lancé par [la veille](veille.md) ne prend et ne modifie aucun ticket, sauf règle contraire de l'équipe : personne n'est là pour relire. ^[cli/veille.ts:40-41]
