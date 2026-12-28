# Development

[Français](developpement.md)

The code and its comments are in French. Comments sometimes cite design notes (`docs/etape…`) that are not published with this repository. In the interface, French texts are written in the code and are the keys of the English dictionaries (`cli/en.ts`, `serveur/src/en.ts`, `serveur/ui/js/en.js`, `site/en.js`); a missing translation makes `serveur/test/langue.test.ts` fail.

Node 24 runs the TypeScript files directly. There is no build step and no npm dependency.

## Repository layout

| Folder | Contents |
|---|---|
| `serveur/` | the server: API, live events, invitations, tickets, administration, and the web interface in `serveur/ui/` |
| `cli/` | the `vaevia` CLI |
| `site/` | the Wiki: template (`gabarit/`), feedback module (`retours/`, contract in [CONTRAT.md](../site/retours/CONTRAT.md)), and `build.js`, which makes one standalone HTML file from `data.json` |
| `methode/` | the method and the exporter recipes given to the agent |
| `adaptateurs/` | add-ons that send feedback from inside an application (Godot 4) |
| `outils/` | Windows installer, offline package |
| `heritage/` | the original skill this tool comes from, kept for comparison: do not modify |

## Build a page without a server

```
node site/build.js site/examples/data.json <folder outside the repository>/site.html site/examples/notes_exemple.json
```

## Tests

```
WDD_TESTS_TMP=<folder outside the repository> node --test "serveur/test/*.test.ts"
WDD_TESTS_TMP=<folder outside the repository> node --test "cli/test/*.test.ts"
WDD_TESTS_TMP=<folder outside the repository> node --test "outils/test/*.test.ts"
```

Each test starts a real server on a free port, in a temporary folder. Git is required.

The browser tests need Edge or Chrome. They end with `TOUT PASSE` (“everything passes”):

```
sh serveur/ui/tests/lancer.sh <output folder outside the repository>
sh site/tests/lancer.sh <output folder outside the repository>
sh site/tests/lancer-http.sh <output folder outside the repository>
```
