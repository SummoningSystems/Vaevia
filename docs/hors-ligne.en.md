# Install on an isolated network

[Français](hors-ligne.md)

For a machine or a server without Internet, the tool installs from a single archive. Once installed, it calls nothing outside. This page explains how to make the archive, how to install it, and what to check with the people in charge of security.

## Make the package (on a connected machine)

```
node outils/paquet-hors-ligne.mjs --out <folder>
```

- **Result**: `<folder>/outil-hors-ligne-<version>.zip`, about 35 MiB with Node.
- **Contents**:
  - the files of this repository tracked by Git, without the tests, `heritage/` and the internal working documents;
  - the Node that ran the script, in `node/`;
  - `MANIFESTE.txt`: the version, the date and the SHA-256 hash of each file.
- **Node**:
  - it must be of the same family as the target machine: Windows x64 for a Windows x64 machine. For another target, run the script on a machine of that family, or add `--sans-node` and install Node 24 through your organisation's channel;
  - the installer and `outil.cmd` use `node/node.exe` before the one in the `PATH`, and then do not offer winget.
- **For security**: read the archive before you carry it to the isolated network. The manifest lets you check, on arrival, that it is complete and intact (`Get-FileHash -Algorithm SHA256`, or `sha256sum -c`).

Docker: on the connected machine, `docker compose build`, then `docker save` the `wdd` image, and `caddy:2.8.4` if you use HTTPS. On arrival, `docker load` (see [acces-distant.en.md](acces-distant.en.md), “Isolated network”).

## Install (on the isolated network)

1. Check the manifest, then unzip the archive in a stable folder, for example `C:\tools\outil-hors-ligne-<version>`.
2. Run `installer.cmd` (double-click). With the Node that is included, nothing goes through winget. Git must be on the machine: it is not included.
3. Local network: `installer.cmd -Network`, with HTTPS in front of the server ([acces-distant.en.md](acces-distant.en.md), “Isolated network”: Caddy's internal authority, or yours).

To update: unzip a new package in place of the old one, then run `installer.cmd`. It backs up the data before it restarts the server.

## What never goes out, and what could

`node outils/verifier-hors-ligne.mjs` reads the code that is shipped: the server, the Wiki page, the web interface, the CLI and the installer. It fails on any external address written in the code. It also lists the places that open a connection. Each one goes to an address given by a person, or to the server itself:

| Connection | When | By default |
|---|---|---|
| CLI → server | at each command | to the address in `.outil.json` |
| Wiki page, web interface → their server | in use | same origin (CSP `default-src 'self'`): nothing external loads |
| Webhook notifications | at each event | **none** until a maintainer sets one; an internal address is refused without `WDD_NOTIF_LOCALES=1` |
| Server → `127.0.0.1` | at start (lock on the data) | loopback |
| Installer → winget | if Node or Git is missing | offered, never without your agreement; not needed with the included Node |
| The agent → its provider | each time it works | **outside the tool**: choose the authorised agent and its provider with the people in charge of security |

## Security checklist

- [ ] Archive read, and manifest checked on arrival.
- [ ] `node outils/verifier-hors-ligne.mjs`: “OK”, on the installed version.
- [ ] HTTPS in front of the server, with an internal authority; root certificate installed on the machines.
- [ ] Notifications: none, or to an internal chat only (`WDD_NOTIF_LOCALES=1`).
- [ ] Backups: folder on another disk (`WDD_SAUVEGARDE`), and a restore tried once (`installer.cmd -Restore`).
- [ ] Agent: the one that security authorises. The watch command limits its tools (`vaevia watch --remember`).
- [ ] Clone of the design repository (`/git/<project>.git`): “clone” tokens given case by case; the repository contains the ids of the feedback authors.

## What has not been checked

There has been no trial on a real isolated network. The archive was made and unzipped on the development machine, where its own Node started the server and the CLI.
