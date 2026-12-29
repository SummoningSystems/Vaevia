# Put the server online for the team (HTTPS)

[Français](acces-distant.md)

By default, the server listens only on the machine that runs it. `-Network` (Windows installer) or `WDD_PORT_PUBLIE` (Docker) opens it to the network, but in plain HTTP: invitation links and session cookies then travel in clear text. A team that does not share an office needs HTTPS in front of the server. This page does it with Caddy, an HTTPS proxy in a single binary, added to Docker Compose.

## What you need

- **A machine that runs Docker**, with ports 80 and 443 open to it. On Ubuntu: `sudo apt install docker.io docker-compose-v2 git`, then `git clone` this repository and follow the steps below from its root.
- **Two names that point to this machine**:
  - one for the administration (`WDD_DOMAINE`, for example `feedback.example.com`);
  - one for the Wikis (`WDD_DOMAINE_PAGES`, for example `feedback-pages.example`).

  Prefer two different domains to a subdomain: see [serveur/README.en.md](../serveur/README.en.md#page-isolation). A project's Wiki holds content sent by agents, and must not run on the origin of the administration.
- **On the Internet:** nothing else. Caddy obtains and renews the certificates by itself (Let's Encrypt).
- **On an isolated network:** an internal authority (see below), and names resolved by the internal DNS or by the `hosts` file of each machine.

On Ubuntu, `./installer-ubuntu.sh --mode internal` (local network) or `--mode internet` does all the steps below and installs Docker. The steps remain useful for another machine, or to understand what it sets up.

## Steps

1. In `.env` (a copy of `.env.exemple`), set the domains:

   ```sh
   WDD_DOMAINE=feedback.example.com
   WDD_DOMAINE_PAGES=feedback-pages.example
   # Isolated network only:
   # WDD_CADDYFILE=Caddyfile.interne
   ```

   `docker-compose.https.yml` derives `WDD_URL`, `WDD_URL_PAGES` and `WDD_HTTPS=1` from these two names: do not fill them in by hand. Leave `WDD_PORT_PUBLIE` at `127.0.0.1:8080`: only Caddy and the machine itself can then reach the server.

2. Start:

   ```sh
   docker compose -f docker-compose.yml -f docker-compose.https.yml up -d
   ```

3. Open `https://<WDD_DOMAINE>/`. On the first start, the link of the admin account is in the container:

   ```sh
   docker compose exec wdd cat /donnees/lien-admin.txt
   ```

4. **On a developer's machine:** `vaevia connect` with `https://<WDD_DOMAINE>`. The connection sentence on the project's screen already gives the right address.

## Isolated network (no Internet)

With `WDD_CADDYFILE=Caddyfile.interne`, Caddy's internal authority signs the certificates (`tls internal`), without any outgoing call. Its root certificate must be installed on each machine of the team, in the store of trusted authorities:

```sh
docker compose -f docker-compose.yml -f docker-compose.https.yml exec caddy cat /data/caddy/pki/authorities/local/root.crt > racine-caddy.crt
```

On each machine:

- **Browsers** read the system's store. Windows: `certutil -user -addstore Root racine-caddy.crt` (or double-click the file, “Install Certificate”, store “Trusted Root Certification Authorities”). Firefox has its own store (Settings, Certificates).
- **The `vaevia` CLI and agents**: Node does not read that store. Set `NODE_EXTRA_CA_CERTS` to the path of the file, then reopen the terminal and the agent. Windows: `setx NODE_EXTRA_CA_CERTS C:\Tools\racine-caddy.crt`; Linux, macOS: `export NODE_EXTRA_CA_CERTS=~/racine-caddy.crt` in the shell profile. Without it, `vaevia connect` fails with a certificate error.

This file is not secret. The private key is, and it stays in the `wdd-caddy` volume. If your network already has its own authority, replace `tls internal` with the paths of its certificate and key (Caddy's `tls <cert> <key>` directive). Notifications to an internal chat also need `WDD_NOTIF_LOCALES=1`.

## Before you open it

- **Invitation and entry links become reachable from the Internet.** An invitation link is valid for 7 days at most, once. The entry link on the pages host is valid for 60 s, once, and is not tied to the browser. Send invitations through a private channel.
- **Backups.** Turn on backups (Administration → Backup; `wdd-sauvegardes` volume), and also back up the `wdd-caddy` volume (certificates, internal authority). Keep a backup as you would a secret: tokens and sessions are hashed in it, but the forge webhook secret and the messaging address are in clear. If a copy is lost, renew those two. To restore under Docker, the server must be stopped:

  ```sh
  docker compose stop wdd
  docker compose run --rm wdd node serveur/src/restaurer.ts /sauvegardes/sauvegarde-YYYYMMDD-HHMMSS
  docker compose start wdd
  ```

  `/donnees` is a mount point and cannot be renamed. The previous data is therefore kept in `/donnees/.avant-restauration-<date>`, in the same volume.
- **Caddy version.** It is pinned (`caddy:2.8.4`). Read its release notes before you change it.
- **Without Docker.** A Caddy installed by hand, on Windows or Linux, works with the same `Caddyfile`:
  - replace `wdd:8080` with `127.0.0.1:8080`;
  - start the server with `WDD_URL`, `WDD_URL_PAGES` and `WDD_HTTPS=1`.

## What has been checked, and what has not

- **Checked, on Docker for Windows (Linux engine)**: both `Caddyfile`s are valid for Caddy 2.8.4. With `Caddyfile.interne`, the complete stack starts, and a Node client that trusts the exported root verifies the certificate. HTTP redirects to HTTPS. The server and CLI test suites also pass on Linux (`node:24` image). `installer-ubuntu.sh` was run from end to end in a new Ubuntu 24.04 container.
- **Checked, `http` mode (the default of `installer-ubuntu.sh`)**: new installation on Ubuntu 24.04, address `http://<IP>:<port>`. From Linux and from Windows (cmd, PowerShell 5.1 and 7), the line given by `<URL>/vaevia` installs the CLI.
- **Not tried yet**: a real Let's Encrypt certificate, Ubuntu 22.04, a Windows machine with the root installed in its store, and an antivirus other than Microsoft Defender.
