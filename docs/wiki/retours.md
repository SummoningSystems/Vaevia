---
titre: Le parcours d'un retour
resume: De l'écriture sur une fiche à la réponse de l'agent, et ce qui empêche deux personnes de s'écraser.
groupe: Les retours
ordre: 20
alias: [retour, retours]
---
Un retour est un petit document attaché à un élément du Wiki. Sa clé est le couple `kind` et `ref` de l'élément, pas son nom affiché : renommer une fiche ne perd pas ses retours. ^[methode/METHODE.md:42]

## Les statuts

```mermaid
flowchart LR
  n[nouveau] --> p[pris]
  n --> q[question]
  n --> f[fait]
  n --> r[refusé]
  p --> f
  p --> r
  q -->|réponse du lecteur| n
```

Il y a cinq statuts. ^[serveur/src/retours.ts:37] Un nouveau retour est forcément `nouveau`, sans réponse, et c'est le serveur qui écrit son auteur, quoi que dise la requête. ^[serveur/src/retours.ts:89-99] Quand une personne complète un retour, il repasse à `nouveau` : l'agent le reverra à sa prochaine lecture. ^[serveur/src/retours.ts:157-163]

## Qui peut faire quoi

La règle tient en une phrase : **les humains écrivent la demande, l'agent écrit la réponse**. Un agent ne modifie que le statut, la réponse et leurs dates. ^[serveur/src/retours.ts:119; serveur/src/retours.ts:137-140] Une personne corrige son propre texte. Sur le retour d'un autre, elle peut seulement ajouter à la fin : le nouveau texte doit commencer par l'ancien. ^[serveur/src/retours.ts:150-163]

Le détail par rôle est sur les fiches [contributeur](#roles--contributeur), [mainteneur](#roles--mainteneur) et [agent](#roles--agent), obtenues en appelant ces mêmes fonctions.

Un mainteneur n'a pas de raccourci : sur le retour d'un autre, il peut le confier à quelqu'un, ou compléter le texte (le retour repasse alors à « nouveau »). Il ne change pas le statut à la main, c'est la réponse de l'agent qui le porte. ^[serveur/src/retours.ts:134-164; docs/architecture.md:96]

## Deux personnes en même temps

Chaque retour porte un numéro de `version`. Toute modification dit quelle version elle a lue. ^[serveur/src/retours.ts:230-240] Si le retour a changé depuis, le serveur répond 409 et joint le document à jour : la page peut montrer ce qui a changé au lieu de l'écraser. ^[serveur/src/retours.ts:63-65]

L'agent répond le plus souvent par lot. Un lot est tout ou rien, 50 entrées au plus : elles sont toutes vérifiées avant la première écriture, et la première qui échoue est nommée. ^[serveur/src/retours.ts:39; serveur/src/retours.ts:267-295] Une série de brouillons envoyée après une séance de test suit la même règle, pour que l'agent n'en lise pas la moitié. ^[serveur/src/retours.ts:199-228]

## Quand plusieurs personnes disent la même chose

- « Moi aussi » ajoute un compte à la liste des personnes concernées, sans toucher au statut ni au texte. ^[serveur/src/retours.ts:300-325]
- Un mainteneur peut fusionner des doublons. Chacun passe à `fait` avec une réponse qui dit où la suite est suivie, et son texte n'est jamais réécrit. Un agent n'a pas ce droit. ^[serveur/src/retours.ts:327-372]

La suite : [comment ces écritures deviennent des commits](depot-de-design.md), et [comment les autres pages ouvertes les voient](temps-reel.md).
