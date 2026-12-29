---
title: Real time
summary: How an open page sees other people's feedback, and stops seeing it when access is removed.
group: Feedback
order: 40
aliases: [SSE stream, real time]
---
An open page keeps a connection to the server (an SSE stream). It receives all the feedback of the project when it opens, then again after each commit. ^[serveur/src/flux.ts:1-4] The list is sent whole, not the difference: a page that missed a message is right again with the next one.

## What goes through the stream

| Event | When | For whom |
|---|---|---|
| `instantane` | after each change of a feedback item | everyone; an external tester only receives their own |
| `tickets` | after each change of a ticket | the team interface, never the pages host |
| `suivi` | when the team sets a state on a card | members, never a tester |
| `demandes` | when a processing request changes state | the team interface |

Sorting is done per connection, on the server: the page does not receive what it is not allowed to show. ^[serveur/src/flux.ts:7-10; serveur/src/flux.ts:42-68]

## Removed access shows right away

A stream can stay open for hours. So checking access when it opens is not enough. The server checks it again before each message and at each ping, every 25 seconds, and cuts the connection as soon as it is no longer valid: expired session, [revoked token](appairage.md), removed role. ^[serveur/src/flux.ts:1-4; serveur/src/flux.ts:18-21; serveur/src/flux.ts:80-86] After a revocation, it does not wait for the next ping. ^[serveur/src/flux.ts:70-71]

The ping also keeps the connection open through proxies, which close a silent one. ^[serveur/src/flux.ts:1-2]

## Notifications listen in the same place

Messages sent to a chat tool observe each broadcast without being able to disturb it: an error on their side is ignored by the stream. ^[serveur/src/flux.ts:14-16] The detail is still to be written: [[Notifications]].

The broadcast goes out after the commit, never before: see [the design repository](depot-de-design.md).
