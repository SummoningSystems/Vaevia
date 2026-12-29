---
titre: Comptes et sessions
resume: Entrer par un lien d'invitation, rester connecté, et pourquoi le Wiki peut avoir sa propre adresse.
groupe: Accès
ordre: 70
alias: [invitation]
---
On n'ouvre pas un compte, on y est invité. Le lien d'invitation crée le compte au moment où il sert, en une transaction : il ne sert qu'une fois, même ouvert dans deux onglets. ^[serveur/src/base.ts:411-436]

## Rester connecté

Une session dure 30 jours. Si elle sert alors qu'il lui reste moins de 15 jours, elle repart pour 30. ^[serveur/src/base.ts:54-58; serveur/src/base.ts:311-321] Une personne qui revient chaque semaine n'est jamais déconnectée ; un navigateur oublié l'est au bout d'un mois.

Un accès perdu se retrouve par un lien de reconnexion, valable 7 jours et une seule fois. ^[serveur/src/base.ts:59; serveur/src/base.ts:437-445] Comme il ouvre **toute** la session du compte visé, un mainteneur n'en crée que pour un membre dont il gère tous les projets. Sinon il entrerait dans un projet qui n'est pas le sien. ^[serveur/src/base.ts:446-452] La règle est revérifiée quand le lien sert, car les droits ont pu changer entre-temps. ^[serveur/src/base.ts:453-463]

Désactiver un compte suffit à le fermer partout : un compte désactivé n'a plus aucun rôle. ^[serveur/src/base.ts:244-252]

## Une requête venue d'un autre site

Le navigateur peut joindre le cookie à une requête déclenchée par une autre page. Toute écriture faite avec un cookie doit donc porter l'en-tête `X-WDD: 1` et venir de la bonne origine. Un agent, qui n'a pas de cookie, n'est pas concerné. ^[serveur/src/auth.ts:107-116]

Sur un réseau local en http, le serveur accepte aussi l'adresse par laquelle on l'a joint. Sans cela, un changement d'adresse IP de la machine empêchait toute connexion. ^[serveur/src/auth.ts:118-130]

## Le Wiki sur sa propre adresse

Le Wiki affiche des données venues d'un projet. Le réglage [`WDD_URL_PAGES`](#reglages--WDD_URL_PAGES) le sert sous un autre nom d'hôte, avec sa propre session, limitée à un seul projet : la session principale n'y vaut rien, un jeton d'agent non plus. ^[serveur/src/auth.ts:1-3; serveur/src/auth.ts:72-82] On passe d'un hôte à l'autre avec un jeton d'entrée, valable 60 secondes et une seule fois. ^[serveur/src/base.ts:55; serveur/src/http.ts:897-923]

## Ce que contient la base

Tout ce qui ouvre un accès est gardé haché : sessions, invitations, jetons. Deux secrets restent en clair, parce que le serveur doit s'en servir : celui du webhook de la forge, et l'adresse de la messagerie avec son secret. ^[serveur/src/base.ts:6-8; serveur/src/forge.ts:29-46] Une sauvegarde se garde donc comme un secret ; si une copie se perd, on renouvelle ces deux-là. ^[serveur/src/sauvegarde.ts:10-11]

Les colonnes sont sur les fiches [sessions](#tables--sessions), [invitations](#tables--invitations) et [jetons](#tables--jetons). Les jetons des agents ont [leur page](appairage.md).
