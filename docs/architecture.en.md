# Architecture

[Français](architecture.md)

## 1. Purpose

A self-hosted tool that lets a team work around a **design wiki** generated from the real data of the project and from pages written by the team. Anyone can leave feedback on each item. An agent, whichever it is, reads the feedback, applies it, answers it and makes the Wiki evolve. All the work of **design and decision** is versioned in Git. The project's code is not in it.

**Any kind of project**, not only video games. What changes from one field to another is configurable per project: the kinds of items (a skill, a monster; or a screen, an alarm, a parameter, a message, a requirement), the types of feedback (“too strong / too weak” for a game; “usability”, “safety”, “requirement” for an application), the exporter and the measuring tool (game bots, simulation, test benches).

## 2. One content model, two ways to fill it

The Wiki always shows two things:

- **design pages**: the intention, written by the team or suggested by the agent;
- **project data**: what exists, read from the code by an exporter (optional).

| | Existing project | New project |
|---|---|---|
| Start | the exporter reads the project; the agent drafts the first pages from the code (origin “deduced”) | a discussion with the agent, in each person's own agent; the agent writes the first pages (origin “workshop”) |
| Then | loop: feedback → the agent processes it → replies → new version | same loop; when the code arrives, an exporter is added and the Wiki shows “planned” next to “done” |

Each page and item says **where it comes from** (`origine`: `equipe` team, `deduit` deduced, `atelier` workshop, `agent`) and **where it stands** (`statut`: `idee` idea, `specifie` specified, `en-cours` in progress, `implemente` implemented, `ecart` gap). What the agent suggests stays “to approve” until a person approves it.

## 3. Components

```
   code machine (project's code)                       server (Docker or Node)
 ┌──────────────────────────────┐            ┌──────────────────────────────────────────┐
 │ agent (Claude, other…)       │  HTTP/CLI  │ API ── design Git repository (sole writer)│
 │  ├ exporter → data.json      ├───────────►│  │     decisions, notes, feedback, tickets│
 │  ├ screenshots               │            │  ├ SQLite: accounts, tokens, index (cache) │
 │  └ `vaevia` (CLI)            │◄───────────┤  ├ builds (data.json, images)              │
 └──────────────────────────────┘            │  └ live events (SSE)                       │
   browser (team)                            │                                            │
 ┌──────────────────────────────┐            │ Wiki: template + feedback module           │
 │ Wiki + web interface         │◄──────────►│ web interface: users, roles, Kanban        │
 └──────────────────────────────┘            └──────────────────────────────────────────┘
```

- **The feedback module** of the Wiki talks to a storage interface with several adapters: `http` (this server), `artifact` (a claude.ai Artifact) and one for tests. Same contract, same fields, same statuses.
- **The agent** uses the `vaevia` CLI. Any agent that can run a shell command can use it.
- **The method** is a plain Markdown document shipped with the tool. A skill or an agent configuration is only a shortcut to it.

### Where the agent runs

On **the machine where the code is**. The exporter calls the project's real functions (for a Godot game: the headless engine; for an application: its own modules), and a screenshot pass can drive the real interface. A server cannot do that in its place. The agent pushes its outputs to the server.

## 4. The design repository (one per project, separate from the code)

```
notes/             notes_<date>.json (What's new, Measures, To approve)
retours/<id>.json  one file per feedback item, replies included
tickets/<id>.md    one ticket per file; status = Kanban column; linked feedback, pages and commits
site.json          settings: title, tabs, kinds, types of feedback, language
suivi.json         progress per card, when it is turned on
```

Written pages are not here. Those that explain the project (`docs/wiki/`, the “Understand” tab) live in the **code repository**, committed with the code they quote; those of a project without code (`design/`, decisions included) live in the project's repository too.

One file per feedback item and per ticket: two simultaneous writes never touch the same file, so there is no merge conflict.

**Outside Git**: accounts, passwords and tokens (SQLite); built pages, which can be regenerated; `data.json` and screenshots, kept per version with the builds.

### The server is the only writer

- Each feedback item carries a `version`. The server refuses a write made on an outdated version (HTTP 409, with the current document).
- A batch is all or nothing (50 writes at most): it is one commit, fully validated before anything is written.
- After each commit, a live event goes to the open pages.
- The commit carries the author's name.
- The API enforces roles: an agent's token can only set the status and the reply of a feedback item.

Writes are serialised by a queue. The only lock that people see is **taking a ticket** (“taken by X”), for a person as for an agent.

## 5. Roles

| Role | Can |
|---|---|
| reader | read |
| contributor | write feedback; edit or delete **their own**; add a detail to someone else's |
| maintainer | decide the “To approve” points, assign a feedback item to someone, merge duplicates, manage tickets, members and tokens; not change by hand the status of someone else's feedback: the agent's reply carries it |
| tester | see only the tabs opened to them, for a limited time, and their own feedback |
| agent | read; answer feedback (status, reply); publish the Wiki; take a ticket; never close one |
| admin | users, invitations, projects |

People join by an invitation link. Nobody needs a Git account.

## 6. Tickets and Kanban

A ticket groups feedback items, the pages concerned and the commits that settle it. Columns are statuses: `a-faire` (to do), `pris` (taken), `en-revue` (in review), `fait` (done). A ticket can exist without feedback. A feedback item keeps its own cycle: `nouveau` (waiting) → `pris` (acknowledged), `question`, `fait` (applied) or `refuse` (declined).

## 7. Security

- Feedback is **data**, never instructions for the agent. The more authors there are, the more it matters.
- Nothing secret goes in the design repository or in the builds: exporters work from an allow list.
- Agent tokens are separate from people's sessions, can be revoked, and are limited to one project.
- The Wikis can be served from another host than the administration: see [serveur/README.en.md](../serveur/README.en.md#page-isolation).
