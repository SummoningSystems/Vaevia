---
title: Connecting a machine
summary: Giving an agent a token without anyone seeing that token, and what the token is worth afterwards.
group: Access
order: 80
aliases: [pairing, agent tokens]
---
An agent needs a token to talk to the server. Copying it by hand would send it through a clipboard, a terminal history or a conversation. Pairing avoids that: neither the person nor the agent sees the token. ^[serveur/src/appairage.ts:1-3]

```mermaid
sequenceDiagram
  participant C as vaevia connect
  participant S as Server
  participant H as Browser
  C->>S: ask for a pairing
  S-->>C: code to show + device code
  H->>S: authorize XXXX-XXXX
  loop every 2 s, 10 min at most
    C->>S: ready yet?
  end
  S-->>C: the token, once only
```

It is the way a television is connected to an account (RFC 8628), started here by [`vaevia connect`](#commandes--connect).

## Two codes, two roles

The code shown is short, without look-alike characters, so it can be copied without a mistake. ^[serveur/src/appairage.ts:36-38] It gives nothing on its own: authorizing it takes an open session. The device code is long and stays in the CLI; the server only keeps its fingerprint. ^[serveur/src/appairage.ts:4-12]

The token does not exist before it is delivered: it is created when the CLI comes to collect it, in the same transaction as the delivery. ^[serveur/src/appairage.ts:228-231] Just before that, the server reads the authorizing account again. If it lost its access between the click and the delivery, nothing is delivered. ^[serveur/src/appairage.ts:248-256]

A token cannot authorize another pairing, otherwise an agent could give itself more tokens. ^[serveur/src/appairage.ts:131-135]

## What a token is worth

A token is limited to one project. ^[serveur/src/auth.ts:87-88] It is never worth more than its owner, checked again **at each request**: ^[serveur/src/base.ts:556-568]

| The owner | The token |
|---|---|
| loses access, or becomes a reader | is worth nothing |
| becomes a contributor | a maintainer token is only worth an agent token |
| gets the role back | gets it back too |

There is nothing to remember when someone leaves the team: removing their role stops their agents and [cuts their open streams](temps-reel.md).

Some tokens are narrower still: publishing from a CI, cloning the repository read-only, sending feedback from an application. ^[serveur/src/base.ts:25-35]

For people it works differently: [accounts and sessions](comptes-sessions.md).
