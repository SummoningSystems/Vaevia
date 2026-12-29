---
titre: De la publication à la page
resume: Ce qui se passe entre « vaevia publish » et le Wiki à jour dans le navigateur.
groupe: Le Wiki
ordre: 50
alias: [publication]
---
Publier reconstruit tout le Wiki à partir du projet. Rien n'est fusionné avec la version en ligne : seuls les [retours](retours.md) survivent, parce qu'ils sont rangés ailleurs. ^[methode/METHODE.md:30]

```mermaid
flowchart TD
  pub[vaevia publish] --> notes[notes datées]
  pub --> exp[exporteur du projet]
  exp --> data[data.json]
  pages[pages rédigées] --> data
  notes --> srv[Serveur]
  data --> srv
  srv --> bjs[site/build.js]
  bjs --> page[page.html]
```

## Sur le poste

La commande [`vaevia publish`](#commandes--publish) vérifie d'abord que l'exporteur peut être lancé : un programme refusé ne doit pas laisser des notes déjà envoyées derrière lui. ^[cli/publier.ts:192-195] Elle supprime ensuite l'ancien `data.json`. Sans ce détail, un exporteur qui n'écrit rien republierait la fois d'avant. ^[cli/publier.ts:196-200] Les [pages rédigées](pages-redigees.md) sont ajoutées à ce moment, quel que soit le langage de l'exporteur. ^[cli/publier.ts:202-209]

Avec `--if-changed`, rien n'est envoyé si les données sont identiques à celles du dernier build, la date d'export mise à part. ^[cli/publier.ts:210-215]

Publier lance une commande écrite dans le dépôt, comme `npm run`. On ne publie donc pas depuis un dépôt dont on n'a pas relu `.outil.json`. ^[cli/publier.ts:12-13]

## Sur le serveur

Chaque envoi reçoit un numéro et son dossier. `build.js` tourne dans un processus à part, deux minutes au plus. S'il refuse les données, le dossier est supprimé, l'agent reçoit la raison et l'ancienne page reste en ligne. ^[serveur/src/builds.ts:164-190]

Le build précédent est passé à `build.js`, qui en tire l'onglet « Changements ». Cette comparaison est calculée, jamais écrite à la main. ^[serveur/src/builds.ts:178-182]

Après la construction, le serveur cherche les retours ouverts dont l'élément n'existe plus. Un renommage détacherait des retours sans que personne ne le voie : l'agent est prévenu dans la réponse. ^[serveur/src/builds.ts:104-107; serveur/src/builds.ts:150-162]

## Combien de versions sont gardées

Le nombre est un réglage, [`WDD_BUILDS_GARDER`](#reglages--WDD_BUILDS_GARDER). S'y ajoutent les builds que cite un retour encore ouvert : on peut toujours revoir la version sur laquelle quelqu'un a réagi. ^[serveur/src/builds.ts:74-86]

## La page d'un testeur externe

Une personne extérieure ne reçoit pas la page de tous avec des onglets masqués. Le serveur en construit une autre, à partir de données réduites à ses onglets, sans notes ni changements. ^[serveur/src/builds.ts:251-274] Les liens vers un onglet retiré disparaissent aussi, car leur libellé nommerait une fiche cachée. ^[serveur/src/builds.ts:229-249]

Le filtre retire des onglets entiers, pas le texte libre qui parle d'un onglet caché. ^[serveur/src/builds.ts:229-231] Aucun onglet n'est ouvert sans être coché, et l'interface signale les [pages rédigées](pages-redigees.md), qui expliquent le fonctionnement interne et nomment des fichiers. ^[serveur/src/builds.ts:218-219]
