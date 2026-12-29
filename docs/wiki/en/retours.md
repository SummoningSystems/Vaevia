---
title: The life of a feedback item
summary: From writing on a card to the agent's reply, and what keeps two people from overwriting each other.
group: Feedback
order: 20
aliases: [feedback]
---
A feedback item is a small document attached to an item of the Wiki. Its key is the pair `kind` and `ref` of that item, not its displayed name: renaming a card does not lose its feedback. ^[methode/METHODE.md:42]

## Statuses

```mermaid
flowchart LR
  n[new] --> p[taken]
  n --> q[question]
  n --> f[done]
  n --> r[declined]
  p --> f
  p --> r
  q -->|the reader answers| n
```

There are five statuses, stored under their French names (`nouveau`, `pris`, `question`, `fait`, `refuse`). ^[serveur/src/retours.ts:37] A new item is always new, without a reply, and the server writes its author, whatever the request says. ^[serveur/src/retours.ts:89-99] When a person adds to an item, it goes back to new: the agent will see it again on its next reading. ^[serveur/src/retours.ts:157-163]

## Who can do what

The rule fits in one sentence: **people write the request, the agent writes the reply**. An agent only changes the status, the reply and their dates. ^[serveur/src/retours.ts:119; serveur/src/retours.ts:137-140] A person corrects their own text. On someone else's feedback, they can only add at the end: the new text must start with the old one. ^[serveur/src/retours.ts:150-163]

The detail per role is on the cards [contributeur](#roles--contributeur) (contributor), [mainteneur](#roles--mainteneur) (maintainer) and [agent](#roles--agent), obtained by calling those same functions.

A maintainer has no shortcut: on someone else's feedback, they can assign it to someone, or add to the text (the item then goes back to new). They do not change the status by hand, the agent's reply carries it. ^[serveur/src/retours.ts:134-164; docs/architecture.md:96]

## Two people at the same time

Each item carries a `version` number. Every change says which version it read. ^[serveur/src/retours.ts:230-240] If the item changed since, the server answers 409 and attaches the current document: the page can show what changed instead of overwriting it. ^[serveur/src/retours.ts:63-65]

The agent mostly replies in batches. A batch is all or nothing, 50 entries at most: all are checked before the first write, and the first one that fails is named. ^[serveur/src/retours.ts:39; serveur/src/retours.ts:267-295] A series of drafts sent after a test session follows the same rule, so that the agent does not read half of it. ^[serveur/src/retours.ts:199-228]

## When several people say the same thing

- “Me too” adds an account to the list of people concerned, without touching the status or the text. ^[serveur/src/retours.ts:300-325]
- A maintainer can merge duplicates. Each one becomes done, with a reply that says where it continues, and its text is never rewritten. An agent does not have this right. ^[serveur/src/retours.ts:327-372]

Next: [how these writes become commits](depot-de-design.md), and [how the other open pages see them](temps-reel.md).
