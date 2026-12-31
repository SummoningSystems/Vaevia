# Vaevia

**English** · [Français](README.fr.md)

**A self-hosted wiki of your project, where every item can receive feedback, and where your coding agent processes that feedback.**

Your agent generates the Wiki from the real data of the project (code, data files, documents, screenshots). The team comments on each item in the browser. The agent reads the feedback, changes the project, replies to each item and publishes the Wiki again. All design work and decisions are kept in a Git repository, separate from your code.

![The Wiki of a demo project: one card per plant, with its values, its tickets and its feedback](docs/images/wiki.png)

## What you get

- **A Wiki that matches the project.** Cards, tables, screenshot galleries and diagrams, built from what the exporter reads in your repository. It shows what changed since the previous version.
- **Pages that explain how it works**, written by the agent from the code. Each passage cites its file and lines; when that code changes, the page says it must be reread. Contradictions between two sources are shown, and the team settles them.
- **Feedback on each item**: a comment, a suggested value, a pasted screenshot. The agent's reply arrives in the same place, live.
- **Tickets and a Kanban board**, linked to the feedback, the Wiki pages and the commits.
- **Points to approve**: what the agent proposes stays “to approve” until a person decides.
- **Any kind of project**: a game, a business application, an existing C++ / Qt code base, a set of Markdown documents, or a project that has no code yet.
- **Any agent that can run a shell command**: Claude Code, Codex or another one. There is an MCP server too.
- **Your server, your data**: the code stays on the developer's machine. The server needs only Node and Git: no npm dependency, no external service.

| Give feedback on an item | Follow the work |
|---|---|
| ![Feedback panel open on an item, with the agent's reply](docs/images/feedback.png) | ![Kanban board with tickets linked to the feedback](docs/images/kanban.png) |

## Look at a real one

Vaevia's own Wiki was made with Vaevia. Its agent wrote ten pages that explain how the tool works, each passage linked to the lines it comes from, next to the commands, roles, settings and tables read from the code. **[Open the demo](https://summoningsystems.github.io/Vaevia/demo/wiki.html)**: it runs in your browser, with feedback turned off. It is a single HTML file, kept in [docs/demo](docs/demo/wiki.html).

[![A page of Vaevia's own Wiki: a diagram, and numbered sources after each statement](docs/images/demo.png)](https://summoningsystems.github.io/Vaevia/demo/wiki.html)

The interface, the Wiki, the CLI and the agent's method exist in English and French. The interface follows the browser's language, and an EN / FR button switches it.

## Quick start

### 1. Start the server

**On Ubuntu, for a team** (22.04 or later):

```sh
git clone https://github.com/SummoningSystems/Vaevia.git vaevia && cd vaevia
./installer-ubuntu.sh
```

The script installs Docker, Compose and Git if they are missing, starts the server, then prints the link that creates the admin account and the address to give to the team. Run it again at any time: it only redoes what is missing.

**On Windows, on your own machine:** clone or download this repository, then double-click `installer.cmd`. It needs Node 24 and Git, and offers to install them with `winget`. Its messages are in French for now; press Enter to accept each default answer. Details: [docs/windows.en.md](docs/windows.en.md).

**With Docker Compose or Node directly:** see [serveur/README.en.md](serveur/README.en.md).

> By default the Ubuntu installer uses plain HTTP: use it on a trusted network only. For HTTPS, on a local network or on the Internet, see [docs/acces-distant.en.md](docs/acces-distant.en.md).

### 2. Create a project and invite the team

Open the server in your browser, go to **Administration**, create a project, then create invitation links in **Members**. People have nothing to install: they open the link.

### 3. Connect your code repository

Open your agent in the code repository and tell it the sentence shown on the project's screen:

```text
Connect this repo to the feedback server <URL> (project <P>) with the vaevia CLI: run vaevia method and follow § 0 (if vaevia is missing: <URL>/vaevia).
```

If the `vaevia` CLI is missing, the agent installs it from your server with one line (Node 24 and Git are required). You click **Authorize** once in the browser. The agent then asks you what the Wiki should show, writes the exporter and publishes the first version.

### 4. Work in a loop

1. The team leaves feedback in the Wiki.
2. You tell your agent “process the feedback”. Or you leave `vaevia watch` running on the code machine, and anyone in the project can start it from the web interface.
3. The agent applies what it can, replies to each item, asks when it is not sure, and publishes the Wiki again.

## Update

| What | How |
|---|---|
| Server on Ubuntu | `./installer-ubuntu.sh --update` |
| Server on Windows | `git pull`, then `installer.cmd` |
| CLI on a developer's machine | `vaevia update` (the CLI says when a newer one is available) |

## Documentation

| Guide | Contents |
|---|---|
| [serveur/README.en.md](serveur/README.en.md) | Run the server, settings, Docker Compose, backups |
| [cli/README.en.md](cli/README.en.md) | The `vaevia` CLI: configuration, exit codes, automatic processing |
| [methode/METHODE.en.md](methode/METHODE.en.md) | The method the agent follows (`vaevia method`) |
| [docs/acces-distant.en.md](docs/acces-distant.en.md) | HTTPS, on the Internet or on a local network |
| [docs/hors-ligne.en.md](docs/hors-ligne.en.md) | Install on a network without Internet |
| [docs/ci/README.en.md](docs/ci/README.en.md) | Publish the Wiki from a CI |
| [docs/retours-depuis-une-application.en.md](docs/retours-depuis-une-application.en.md) | Send feedback from inside an application or a Godot game |
| [docs/architecture.en.md](docs/architecture.en.md) | How it is built, and why |
| [docs/developpement.en.md](docs/developpement.en.md) | Repository layout and tests |

Some reference documents exist only in French: the exporter recipes ([methode/exporteurs.md](methode/exporteurs.md)), the format of `data.json` ([site/SCHEMA.md](site/SCHEMA.md)) and the detailed API routes ([serveur/README.md](serveur/README.md)). Agents read them without difficulty.

## License

Copyright (C) 2026 Summoning Systems

Vaevia is free software under the [GNU Affero General Public License, version 3](LICENSE) (AGPL-3.0-only). You can use, change and share it, including at work. If you distribute it, or let people use a modified version over a network, you must give those people the source code of your version under the same license. It comes without any warranty.
