# Server

[Français, with the detailed API routes](README.md)

The server serves each project's Wiki, keeps the feedback in the project's design Git repository (one commit per write), sends changes live to the open pages, and serves the web interface (tickets, members, administration).

Node 24, TypeScript run directly, no npm dependency. Git must be in the `PATH`.

- On Ubuntu, the simplest way is `./installer-ubuntu.sh` ([README](../README.md#quick-start)).
- On Windows: `installer.cmd` ([docs/windows.en.md](../docs/windows.en.md)).

## Run it with Node

```sh
WDD_DONNEES=<data folder outside this repository> node serveur/src/principal.ts
```

On the first start, it prints **once** a link that creates the admin account (valid for 7 days, single use), and writes it to `<WDD_DONNEES>/lien-admin.txt`. The file is deleted once the link has been used. To stop: Ctrl+C or SIGTERM.

**Admin link lost, or no session left?** On the server's machine:

```sh
node serveur/src/lien.ts --donnees <data folder> reconnexion --admin
```

**Passwords** are optional. A member can choose one when they join or from Home, to sign in again from another browser with their display name. Failed attempts are limited per name and per IP address. Over plain HTTP, the password travels in clear text: the interface says so.

## Settings

Environment variables. Their names are in French; with Docker Compose they go in `.env`.

| Variable | Role | Default |
|---|---|---|
| `WDD_DONNEES` | data folder; refused inside this repository; one server at a time | (required) |
| `WDD_PORT` | port to listen on | `8080` |
| `WDD_HOTE` | address to listen on | `127.0.0.1` (`0.0.0.0` in Docker) |
| `WDD_URL` | public address (`https://feedback.example.com`): invitation links and origin check. In plain `http://`, without `WDD_URL_PAGES` or `WDD_HTTPS`, the address by which people reach the server is accepted too, so sign-in still works when the machine's IP has changed | taken from the request |
| `WDD_HTTPS` | `1` behind an HTTPS proxy: `Secure` session cookie | — |
| `WDD_URL_PAGES` | origin of the Wikis, on **another host name** (see “Page isolation”); requires `WDD_URL` | — (same origin) |
| `WDD_LANGUE` | `fr` or `en`: language of the notifications, and of the answers when a request asks for none. The interface and the Wiki follow each browser | `fr` |
| `WDD_SAUVEGARDE` | backup folder, preferably on another disk | `<WDD_DONNEES>-sauvegardes` |
| `WDD_SAUVEGARDE_HEURES` | hours between two automatic backups; `0` = never | `24` |
| `WDD_SAUVEGARDE_GARDER` | number of backups kept | `7` |
| `WDD_NOTIF_LOCALES` | `1`: webhook notifications allowed to `http` and internal addresses | — (public `https` only) |

## Docker Compose

From the root of the repository:

1. Prepare the settings, then set `WDD_URL` in `.env` as soon as the server is not reached at `http://localhost:8080`:

   ```sh
   cp .env.exemple .env
   ```

2. Start, then wait for the `healthy` state:

   ```sh
   docker compose up -d        # add --build after an update of the repository
   docker compose ps
   ```

3. Read the link of the admin account, then open it in a browser:

   ```sh
   docker compose exec wdd cat /donnees/lien-admin.txt
   ```

   In Git Bash on Windows, prefix the command with `MSYS_NO_PATHCONV=1`, or run it from PowerShell. The link is also in `docker compose logs wdd`: keep that log private.

4. Admin link lost:

   ```sh
   docker compose exec wdd node serveur/src/lien.ts --donnees /donnees reconnexion --admin
   ```

Good to know:

- The data is in the `wdd-donnees` volume. `docker compose down` keeps it; `down -v` **deletes** it.
- By default the port is published on `127.0.0.1:8080`, so only the machine itself reaches the server. `WDD_PORT_PUBLIE=8080` opens it to the network, in plain HTTP. On Linux, Docker's own rules come before ufw and firewalld: the host's firewall does not protect that port.
- **HTTPS proxy** (Caddy, nginx, Traefik…): set `WDD_URL=https://…` and `WDD_HTTPS=1`, and forward the requests **with their original `Host` header**. Live updates use SSE with a ping every 25 s: the proxy's read timeout must be longer. A ready-made setup with Caddy is in [docs/acces-distant.en.md](../docs/acces-distant.en.md).

## Page isolation

A project's Wiki is built from data sent by an agent: it is active content. Without `WDD_URL_PAGES`, it is served from the same origin as the administration, and the page's content security policy (CSP) is the only protection. With `WDD_URL_PAGES`, the Wikis have their own host, where neither the administration session nor the agent tokens are valid.

```sh
WDD_URL=https://feedback.example.com WDD_URL_PAGES=https://feedback-pages.example WDD_HTTPS=1
```

Both names point to the same server. An unknown `Host` header then gets a 421 response.

Limits:

- **Another domain is better than a subdomain.** From a subdomain, a page's script can set a cookie on the parent domain, and so sign someone out of the administration. It cannot sign them in as someone else.
- **Projects are not isolated from each other on the pages host.** A script in one project's page could write feedback in another project, in the name of a visitor who has opened both.
- **The entry link is not tied to the browser.** A member who sends their own entry link to someone (valid for 60 s, once) signs them in under their name in that project's Wiki.

## Backups

The server makes a backup every 24 hours and keeps the last 7. **Administration → Backup** shows their state and has a **Back up now** button.

To restore, stop the server first:

```sh
node serveur/src/restaurer.ts <backup folder> <data folder>
```

The command checks the whole backup before it writes anything, and keeps the previous data next to the new one. On Windows, `installer.cmd -Restore <backup folder>` does it all. For Docker, see [docs/acces-distant.en.md](../docs/acces-distant.en.md#before-you-open-it).
