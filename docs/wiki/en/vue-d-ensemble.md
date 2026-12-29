---
title: Overview
summary: What Vaevia does, the three pieces it is made of, and where to start reading.
group: Start here
order: 10
aliases: [Architecture]
---
Vaevia builds a Wiki from the real data of a project and lets the team write feedback on every item. A coding agent reads that feedback, changes the project, replies to each item and publishes a new version of the Wiki. ^[docs/architecture.md:9]

The project's code never goes to the server. The agent works on the machine that holds the code, because the exporter calls the project's real functions, and it only sends their output. ^[docs/architecture.md:54-56]

## The three pieces

```mermaid
flowchart LR
  subgraph poste[Code machine]
    agent[Coding agent]
    cli[vaevia CLI]
    exp[Project exporter]
  end
  subgraph serveur[Server]
    api[HTTP API]
    git[(Design repository)]
    base[(outil.sqlite)]
    build[build.js]
  end
  equipe[The team's browser]
  agent --> cli
  cli -->|runs| exp
  cli -->|data, replies| api
  api --> git
  api --> base
  api -->|runs| build
  equipe -->|feedback| api
  api -.->|real time| equipe
```

| Piece | Where it runs | What it does |
|---|---|---|
| Server (`serveur/src`) | a machine of the team | keeps the feedback, checks rights, builds and serves the Wiki |
| CLI (`cli`) | the code machine | publishes, reads feedback, sends replies |
| Template (`site`) | run by the server | turns `data.json` into one HTML page |

When it starts, the server locks its data folder, opens the database, then reads every design repository again: the repository is the reference, memory is only a copy. An unreadable repository is skipped and logged; the other projects start anyway. ^[serveur/src/principal.ts:35-71]

## Where each thing lives

| Data | Kept in | Why there |
|---|---|---|
| Feedback, tickets, notes, tracking | [the design repository](depot-de-design.md), one Git repository per project | the history of decisions reads commit by commit |
| Accounts, sessions, tokens, requests | `outil.sqlite` | a secret or a running state has no place in Git |
| `data.json` and built pages | `builds/<n>/`, next to the repository | all of it can be rebuilt, and it takes space |

The first two rows are a choice written at the top of the database code; the third, at the top of the builds code. ^[serveur/src/base.ts:1-5; serveur/src/builds.ts:1-4]

## Where to read next

- To understand how it is used: [the life of a feedback item](retours.md), then [tickets](tickets.md).
- To understand the Wiki: [from publishing to the page](publication.md) and [written pages](pages-redigees.md), like this one.
- For security: [accounts and sessions](comptes-sessions.md), then [connecting a machine](appairage.md).
- For the agent that works on its own: [the watcher](veille.md).
