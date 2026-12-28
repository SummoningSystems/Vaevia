# Développement

[English](developpement.en.md)

Les commentaires du code citent parfois des notes de conception (`docs/etape…`) qui ne sont pas publiées avec ce dépôt.

## Organisation du dépôt

- `site/` : le site de retours.
  - `site/gabarit/template.html` : le gabarit, réduit à l'affichage ;
  - `site/retours/` : le module retours (`retours.js`, `retours.css`), les adaptateurs de stockage (`stockage-<nom>.js`) et leur contrat ([site/retours/CONTRAT.md](../site/retours/CONTRAT.md)) ;
  - `site/build.js` : construit la page (un seul fichier HTML autonome) ; `site/valider-notes.js` : règles des notes datées, partagées avec le serveur et la CLI ; `site/changements.js` : changements entre deux builds et refs d'une page, partagés avec le serveur ; `site/banc_essai.js` et `site/tests/` : banc d'essai et scénarios de régression.
- `serveur/` : le serveur (retours dans un dépôt Git de design, API, SSE, invitations, notes datées, jetons à rôle, import depuis claude.ai) ; lancer, variables et routes : [serveur/README.md](../serveur/README.md).
- `cli/` : la CLI `vaevia`, tout ce dont un agent a besoin pour traiter les retours (lire, répondre par lot, notes, export, import) ; commandes, configuration et codes de sortie : [cli/README.md](../cli/README.md).
- `heritage/site-retours/` : copie du skill `site-retours` (gabarit, build, banc d'essai, scénarios). Référence de comparaison : ne pas modifier.

## Construire une page

```
node site/build.js <data.json> <page.html> [notes.json ...] [--notes-dir <dossier>] [--no-notes] [--stockage=artifact] [--template <gabarit.html>] [--check]
```
Exemple : `node site/build.js site/examples/data.json <sortie hors dépôt>/site.html site/examples/notes_exemple.json`.
Schéma de `data.json` et des notes : [site/SCHEMA.md](../site/SCHEMA.md). Les notes ne sont lues que si elles sont données (fichiers ou `--notes-dir`, le dossier `notes/` du projet), jamais dans `site/`.
`--stockage` choisit l'adaptateur `site/retours/stockage-<nom>.js` (`artifact` par défaut : base d'un Artifact claude.ai ; `http` : serveur, qui construit lui-même ses pages).

## Tests du serveur et de la CLI

```
WDD_TESTS_TMP=<dossier hors dépôt> node --test "serveur/test/*.test.ts"
WDD_TESTS_TMP=<dossier hors dépôt> node --test "cli/test/*.test.ts"
```
Chaque test démarre un vrai serveur sur un port libre, dans un dossier temporaire ; ceux de la CLI la lancent en sous-processus avec un `APPDATA` / `HOME` temporaire. Demande Node 24 et Git.

## Tests de régression du système de retours

```
sh site/tests/lancer.sh <dossier de sortie hors dépôt>
```
Attendu : `TOUT PASSE`, avec 83 vérifications PASS sur 11 modes (normal 62, readonly 3, denywrite 2, quota 1, unavailable 1, revoked 3, snapretry 2, silent 3, offline 3, nodb 2, nouser 1). Demande Node 18+ et Edge ou Chrome.

La base d'origine se rejoue de la même façon pour comparer : `sh heritage/site-retours/tests/lancer.sh <autre dossier>`.

Les mêmes scénarios, inchangés, se rejouent contre le serveur avec l'adaptateur `http` :

```
sh site/tests/lancer-http.sh <dossier de sortie hors dépôt>
```

Attendu : `TOUT PASSE`, avec 82 PASS sur 10 modes ; `nouser` est sans objet en HTTP. Demande Node 24, Git et Edge ou Chrome. Détail : [site/tests/README-http.md](../site/tests/README-http.md).
