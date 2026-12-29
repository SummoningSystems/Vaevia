---
titre: Les pages rédigées
resume: Comment ces pages sont écrites, vérifiées et corrigées, et ce qui les empêche de vieillir en silence.
groupe: Le Wiki
ordre: 60
alias: [pages rédigées]
---
Les fiches du Wiki disent ce qui existe : une commande, une table, un réglage. Elles ne disent pas comment les choses marchent ensemble, ni pourquoi. Les pages rédigées font ce travail. Ce sont des fichiers Markdown du dépôt du code, écrits par l'agent et commités avec le code qu'ils expliquent. ^[cli/pages.ts:1-8]

Les valeurs restent sur les fiches, où l'exporteur les lit. Une page renvoie à la fiche plutôt que de recopier un chiffre qui changera.

## Le problème de la prose

Un texte généré devient faux dès que le code change, et rien ne le montre. Quatre mécanismes répondent à cela.

```mermaid
flowchart LR
  page[Page] -->|cite| code[Lignes de code]
  code --> verif{Empreinte identique ?}
  verif -->|oui| ok[Page à jour]
  verif -->|même texte, plus loin| suit[Numéros suivis]
  verif -->|non| alerte[Bandeau « à relire »]
```

**Chaque passage cite sa source.** Un fichier et des lignes, à la fin de la phrase qu'ils appuient. Le code lui-même n'est jamais envoyé au serveur, seulement le chemin et les numéros. ^[cli/pages.ts:9-11]

**Le code cité est surveillé.** [`vaevia pages seal`](#commandes--pages-seal) note l'empreinte des lignes citées. Si le bloc a seulement bougé dans le fichier, les numéros suivent. S'il a changé, la page porte un bandeau jusqu'à sa relecture. ^[cli/pages.ts:92-106]

**Une source introuvable bloque la publication** quand la page n'a jamais été vérifiée. Une page déjà vérifiée est publiée avec son bandeau : un fichier renommé ne doit pas empêcher d'envoyer le reste. ^[cli/pages.ts:96-98; cli/pages.ts:155-157]

**Les désaccords sont affichés.** Quand deux sources se contredisent, la page ne choisit pas en silence. Elle les montre côte à côte, et le point rejoint « À valider », où l'équipe tranche avec les mêmes boutons que d'habitude. ^[site/build.js:320-332]

## Le bilan de santé

[`vaevia pages check`](#commandes--pages-check) relit l'ensemble : liens cassés, pages où rien ne mène, parties sans source, sujets nommés mais jamais écrits, noms de code cités partout sans explication, dossiers que rien ne mentionne. ^[site/pages.js:244-306; cli/pages.ts:205-213] C'est la liste de travail de l'agent pour la fois suivante.

Un sujet encore sans page s'écrit entre doubles crochets. Il apparaît en pointillé au lieu de casser un lien. ^[site/pages.js:15-16]

## Vérifier qu'une source dit bien ce que la page affirme

Le contrôle voit qu'une source existe, pas qu'elle prouve la phrase. [`vaevia pages sources`](#commandes--pages-sources) met donc chaque phrase en face des lignes qu'elle cite, en plusieurs parties quand la page est longue. L'agent les relit, corrige, puis scelle la page. ^[cli/pages.ts:252-257]

Le sceau nomme le commit seulement si le code relu y est déjà. Sinon, le lien vers la source mènerait à d'autres lignes. ^[cli/pages.ts:312-314]

## Une bonne réponse devient une page

Quand un retour demande une explication, la réponse de l'agent se perdrait dans un fil. Si elle peut servir à d'autres, il l'ajoute à une page, note l'identifiant du retour dans l'en-tête, et répond en une phrase qui nomme la page. ^[methode/METHODE.md:442]

## Ce que l'agent ne décide pas

Chaque page est marquée comme écrite par l'agent et porte le même bouton « Retour » que les fiches, sur la page et sur chaque partie. Un sceau dit que la page a été relue contre le code, pas qu'elle a été approuvée par l'équipe. ^[cli/pages.ts:282-284]

Sans la clé `publier.pages` dans `.outil.json`, rien n'est lu ni publié : c'est le réglage d'un projet dont le code ne doit pas être décrit. ^[cli/pages.ts:6-7]

La suite : [comment les pages rejoignent le Wiki](publication.md).
