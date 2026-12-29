---
title: Tickets
summary: Grouping feedback into one piece of work, taking it, and why an agent never closes it.
group: Agents
order: 90
aliases: [ticket]
---
A ticket groups feedback that forms one piece of work. It is a file of the [design repository](depot-de-design.md), with its holder, its criteria and the commits attached to it. ^[docs/architecture.md:105; serveur/src/tickets.ts:1-4]

## The cycle

```mermaid
flowchart LR
  a[to do] -->|take| p[taken]
  p -->|review| r[in review]
  r -->|send back| p
  p -->|release| a
  p -->|close| f[done]
  r -->|close| f
  f -->|reopen| a
```

A single function changes the status or the holder of a ticket. Every route goes through it, which keeps the rules in one place. ^[serveur/src/tickets.ts:73-113]

- **Taking** a ticket someone already holds is refused. A maintainer can force it, nobody else. ^[serveur/src/tickets.ts:79-85]
- **Releasing** also works from “in review”, for the holder or a maintainer. ^[serveur/src/tickets.ts:86-90]
- **Closing** is for people. The refusal comes before the question of the role is even asked: a token with the maintainer role does not close either. ^[serveur/src/tickets.ts:101-107]
- **Reopening** is reserved for maintainers. ^[serveur/src/tickets.ts:108-111]

Closing writes the ticket and its feedback in a single commit. So a failure cannot leave a ticket done with its [feedback](retours.md) still open. ^[serveur/src/tickets.ts:1-4]

## Commits attach themselves

The code forge can notify Vaevia at each push. A “T-12” in a commit message attaches the commit to ticket T-12. “fixes T-12” does nothing more: a commit message is data, not an order. ^[serveur/src/forge.ts:1-4]

## On the agent's side

The method asks to [take](#commandes--tickets-take) before working and to [release](#commandes--tickets-release) when stopping. ^[methode/METHODE.md:374] An agent started by [the watcher](veille.md) takes and changes no ticket, unless the team rules otherwise: nobody is there to review. ^[cli/veille.ts:40-41]
