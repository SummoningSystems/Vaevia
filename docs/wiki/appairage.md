---
titre: Brancher un poste
resume: Donner un jeton à un agent sans que personne ne voie ce jeton, et ce que vaut ce jeton ensuite.
groupe: Accès
ordre: 80
alias: [appairage, jetons d'agent]
---
Un agent a besoin d'un jeton pour parler au serveur. Le recopier à la main le ferait passer par un presse-papiers, un historique de terminal ou une conversation. L'appairage l'évite : ni la personne ni l'agent ne voit le jeton. ^[serveur/src/appairage.ts:1-3]

```mermaid
sequenceDiagram
  participant C as vaevia connect
  participant S as Serveur
  participant H as Navigateur
  C->>S: demander un appairage
  S-->>C: code à montrer + code d'appareil
  H->>S: autoriser XXXX-XXXX
  loop toutes les 2 s, 10 min au plus
    C->>S: et maintenant ?
  end
  S-->>C: le jeton, une seule fois
```

C'est le principe de la connexion d'une télévision à un compte (RFC 8628), lancé ici par [`vaevia connect`](#commandes--connect).

## Deux codes, deux rôles

Le code montré est court, sans caractère ambigu : il se recopie sans erreur. ^[serveur/src/appairage.ts:36-38] Il ne donne rien à lui seul, il faut une session ouverte pour l'autoriser. Le code d'appareil est long et reste dans la CLI ; le serveur n'en garde que l'empreinte. ^[serveur/src/appairage.ts:4-12]

Le jeton n'existe pas avant d'être livré : il est créé quand la CLI vient le chercher, dans la même transaction que la livraison. ^[serveur/src/appairage.ts:228-231] Juste avant, le serveur relit le compte qui a autorisé. S'il a perdu son accès entre le clic et la livraison, rien n'est livré. ^[serveur/src/appairage.ts:248-256]

Un jeton ne peut pas autoriser un autre appairage, sinon un agent pourrait se donner d'autres jetons. ^[serveur/src/appairage.ts:131-135]

## Ce que vaut un jeton

Un jeton est limité à un projet. ^[serveur/src/auth.ts:87-88] Il ne vaut jamais plus que son propriétaire, relu **à chaque requête** : ^[serveur/src/base.ts:556-568]

| Le propriétaire | Le jeton |
|---|---|
| perd son accès, ou devient lecteur | ne vaut plus rien |
| devient contributeur | un jeton mainteneur ne vaut plus que comme agent |
| retrouve son rôle | le retrouve aussi |

Il n'y a rien à penser quand une personne quitte l'équipe : retirer son rôle arrête ses agents et [coupe leurs flux ouverts](temps-reel.md).

Certains jetons sont plus étroits encore : publier depuis une CI, cloner le dépôt en lecture, envoyer des retours depuis une application. ^[serveur/src/base.ts:25-35]

Pour les personnes, c'est autre chose : [comptes et sessions](comptes-sessions.md).
