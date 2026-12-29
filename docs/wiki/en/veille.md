---
title: The watcher
summary: The “Process feedback” button, from the interface to the agent started on the code machine.
group: Agents
order: 100
aliases: [the watcher, vaevia watch, Process feedback]
---
A member clicks “Process feedback” in the interface. On the code machine, [`vaevia watch`](#commandes--watch) takes the request and starts the agent the developer chose. ^[cli/veille.ts:1-7]

## The path of a request

```mermaid
sequenceDiagram
  participant E as Interface
  participant S as Server
  participant V as vaevia watch
  participant A as Agent
  E->>S: create the request
  V->>S: any request? (every 5 s)
  S-->>V: yes
  V->>S: take
  V->>A: start
  loop every 15 s
    V->>S: heartbeat + end of the output
    S-->>V: cancelled or not
  end
  A-->>V: exit code
  V->>S: finish + summary
```

There is only one active request per project. The database guarantees it with a unique index: two clicks at the same instant do not give two agents. ^[serveur/src/base.ts:154-155; serveur/src/demandes.ts:76-79]

| Nothing happens any more | What the server concludes |
|---|---|
| A request taken, without a heartbeat for 120 s | failed, “watcher lost” |
| A request waiting for 24 h | cancelled |

These delays are applied when someone reads or writes a request of the project, not by a timer. ^[serveur/src/demandes.ts:13-16; serveur/src/demandes.ts:34-36; serveur/src/demandes.ts:114-127]

## What protects the developer's machine

- **The command never comes from the repository.** The developer types it, and it is kept in their personal folder. In `.outil.json`, one commit would be enough to run anything at each click. ^[cli/veille.ts:9-12]
- **Nothing the requester types reaches the agent.** They choose at most a profile name, among those the machine announces. ^[serveur/src/demandes.ts:174-177]
- **Tokens are masked** in the output sent to the server, before any cut: cutting first could separate a token from its prefix and let it through. ^[cli/veille.ts:124-133]
- **The repository is compared before and after.** A commit, a branch or a stash that appeared meanwhile puts an alert at the top of the summary. ^[cli/veille.ts:42-48; cli/veille.ts:157-195]

The last protection has a known limit: pushing an already existing commit to an address leaves no local trace. Only the command's deny list prevents it. ^[cli/veille.ts:162-163]

## When nobody is in front of the screen

An agent started this way reads and answers [feedback](retours.md), changes files and publishes. It has no Git command and does not touch [tickets](tickets.md). Its changes stay in the working copy, to be reviewed before committing. ^[cli/veille.ts:40-41]

Its token is the one of the machine: see [connecting a machine](appairage.md).
