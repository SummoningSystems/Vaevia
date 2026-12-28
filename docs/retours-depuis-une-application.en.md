# Feedback from inside an application

[Français](retours-depuis-une-application.md)

A tester sends feedback without leaving the software they are trying: a game, a desktop application, a business tool, a web application. A key opens a small form. The feedback is attached to the Wiki card of the object concerned, with a screenshot.

The protocol depends on no engine: a few HTTP requests. The Godot add-on (`adaptateurs/godot/`) is the first adapter. A `curl` example follows, and any other language can do the same.

## Principle

- **Anchor**: the application knows the ref of what it shows, the same as in the exporter's `data.json`: `kind:ref`, for example `screen:options`, `plant:tomato`, `weapon:longbow`. It sends it as the target (`cible`).
  - The server finds the card in the last build, former refs included, and completes the name, the tab and the anchor.
  - A target unknown to the last build, or no target, gives a feedback item “without a card”, which the team files.
- **Token**: never put an agent token in a build that you distribute. The application gets a “feedback” token by pairing: it shows a code, and the tester authorizes it in the browser where they are signed in.
  - The token only creates feedback and sends screenshots, in the tester's name: it reads nothing.
  - It expires after 30 days, or when an external tester's access ends.
  - It is kept on the tester's machine, never in the build.
- **Limit**: 100 feedback items and 50 screenshots per person and per day, all “feedback” tokens together. A new pairing does not reset it.

## Protocol

The field names and values are in French; they are part of the protocol.

| Step | Request | Response |
|---|---|---|
| 1. Ask for a pairing | `POST /api/appairage` `{ "poste": "My game · Windows", "projet": "<project>", "role": "retour" }` | `201 { code_appareil, code, expire, intervalle }` |
| 2. The tester authorizes | they open `<server>/appairage?code=<code>` and click “Authorize” | (browser) |
| 3. Fetch the token | `POST /api/appairage/jeton` `{ "code_appareil": "…" }`, every `intervalle` seconds | `202` waiting, `200 { jeton, expire, … }` once, `410` refused or expired |
| 4. Attach a screenshot (optional) | `POST /api/p/<project>/captures`, raw PNG or WebP body, 2 MiB and 4096 px at most, `Authorization: Bearer <token>` | `201 { id }` |
| 5. Send the feedback | `POST /api/p/<project>/retours/app`, `Authorization: Bearer <token>` | `201 { id, fiche: { trouvee, kind, ref, name, anchor } }` |

Body of step 5:

| Key | Required | Value |
|---|---|---|
| `text` | yes | the feedback, not empty |
| `cible` | no | `kind:ref`; missing: feedback without a card |
| `cat` | no | `bug` (default), `idee` (idea), `texte` (text), `fort` (too strong), `faible` (too weak), `autre` (other) |
| `captures` | no | ids returned by step 4, 3 at most |
| `contexte` | no | one line, 300 characters at most: version, screen, system; added at the end of the text |

Errors:

- 401: token revoked, expired, or its owner has no access. Pair again.
- 403: this token cannot use this route.
- 400: invalid body (the message says why).
- 429: daily limit reached.

The same routes work for any signed-in feedback author, or with a “feedback” token created in Members → Agent tokens. That is useful for a demonstration machine or an in-house tool.

## Example with curl

```sh
S=https://feedback.example.com P=garden
# 1 to 3: pairing (once per machine)
curl -s -X POST $S/api/appairage -H 'Content-Type: application/json' -d '{"poste":"curl trial","projet":"'$P'","role":"retour"}'
#   → open $S/appairage?code=XXXX-XXXX in the browser, authorize, then:
curl -s -X POST $S/api/appairage/jeton -H 'Content-Type: application/json' -d '{"code_appareil":"<code_appareil>"}'
# 4 and 5: feedback with a screenshot
ID=$(curl -s -X POST $S/api/p/$P/captures -H "Authorization: Bearer $TOKEN" -H 'Content-Type: image/png' --data-binary @screen.png | sed 's/.*"id":"\([^"]*\)".*/\1/')
curl -s -X POST $S/api/p/$P/retours/app -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"text":"The Sow button is hidden","cible":"screen:sowing","cat":"bug","captures":["'$ID'"],"contexte":"Garden 0.3 · Windows"}'
```

## Godot 4 add-on

The add-on is in `adaptateurs/godot/addons/retours_app/`. Its form and its settings are in French for now.

1. **Install**: copy the `addons/retours_app` folder into the project, then enable the plugin (Project → Project Settings → Plugins). It adds the `RetoursApp` autoload.
2. **Configure** (Project Settings, `retours_app` section):
   - `serveur`: the server's address;
   - `projet`: the project's id;
   - `touche`: the key, F8 by default;
   - `actif`: `debug` by default (debug builds only); `toujours` (always), for a test build exported in release mode; `jamais` (never).
3. **Anchor**: set the `retours_ref` metadata on the nodes that match a Wiki card, with the same ref as the exporter: the root of a scene for a screen (`screen:options`), a control or an object for an item (`weapon:longbow`).
   - The target is the control under the pointer, or its closest parent that has the metadata. Otherwise, it is the root of the current scene. Otherwise, the feedback goes without a card.
   - For an object of the world (2D, 3D), call `RetoursApp.envoyer(text, "weapon:longbow")` from your own selection code.
4. **Use**:
   - The key takes a screenshot, then opens the form (text, category, screenshot attached or not).
   - The first time, the form offers to link this copy to the server. It shows the code, opens the browser, and keeps the token in `user://retours_app.cfg`.
   - Without the form: `RetoursApp.envoyer(text, target, category, image)`, `RetoursApp.appairer()`, `RetoursApp.cible_courante()`. Signals: `envoye(id)`, `erreur(message)`, `code_appairage(code, address)`, `appaire(name)`.

## What has been checked, and what has not

- **Checked**: the protocol (automated tests, without an adapter), the authorization screen in the browser, and the add-on with Godot 4.7.2 on a temporary project and in a temporary copy of a real game.
- **Not checked**: an exported build, and HTTPS from Godot (the system must trust the certificate of a self-hosted server).
- **Not available**: Unity, Unreal and web adapters. The protocol above is enough to write one.
- **Up to you**: setting the `retours_ref` metadata, with the refs of your `data.json`.
