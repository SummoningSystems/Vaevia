// Les tests lisent les messages français, quelle que soit la langue du poste : à importer avant la CLI (langue.ts lit la
// variable une fois, au chargement). L'anglais : langue.test.ts, en sous-processus.
process.env.VAEVIA_LANG = "fr";
