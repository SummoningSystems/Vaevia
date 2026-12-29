---
title: The design repository
summary: Why every write is a Git commit, and what happens when Git fails halfway.
group: Feedback
order: 30
aliases: [design repository]
---
Each project has its own Git repository, created by the server with `site.json` and the `retours/` (feedback) and `notes/` folders. ^[serveur/src/depot.ts:133-147] A feedback item is a file, and so is a ticket. The history of a project can be read with a plain `git log`, without Vaevia.

The server is the only one to write there. It runs Git with its own configuration: neither the machine's nor the `GIT_*` environment variables apply. ^[serveur/src/depot.ts:102-108]

## One write, one commit

```mermaid
sequenceDiagram
  participant P as Page or agent
  participant F as Project queue
  participant G as Git repository
  participant M as Memory
  P->>F: write + version read
  F->>F: version and rights checked
  F->>G: files, git add, git commit
  G-->>F: new commit
  F->>M: index updated
  F-->>P: success, then broadcast
```

The writes of a project go one after the other through a queue. ^[serveur/src/depot.ts:56-64] The version is checked inside the queue, just before writing: two simultaneous requests cannot both get through. ^[serveur/src/retours.ts:242-251]

The order matters. The commit first, memory next: if Git fails, memory has not moved and still equals the last commit. ^[serveur/src/depot.ts:336-396]

## When Git fails

| Situation | What the server does |
|---|---|
| Another program holds a Git lock | tries again after a short pause ^[serveur/src/depot.ts:111-121] |
| The commit fails | the files go back to the last commit and the request gets a 503 error ^[serveur/src/depot.ts:367-383; serveur/src/retours.ts:169-175] |
| Putting the files back fails too | no more writes in this project until it succeeds ^[serveur/src/depot.ts:309-319] |
| Git fails **after** the commit | the write is done: the server reads everything again and answers with a success ^[serveur/src/depot.ts:374-381] |
| The machine stops abruptly | at the next start, leftover locks are deleted and uncommitted files are erased ^[serveur/src/depot.ts:149-159; serveur/src/depot.ts:263-281] |

The fourth case is the least obvious. Answering with an error would make the client try again, and get a conflict for a write that had worked.

## What the design document planned

The [written pages](pages-redigees.md) are not here: they live in the code repository, next to what they cite. The first plan had pages edited on a branch of the server and an “editor” role; that part was dropped. The only lock is [taking a ticket](tickets.md). ^[docs/architecture.md:68; docs/architecture.md:88]

This repository is copied with the rest of the data: see [[Backups]]. What gets written here most: [feedback](retours.md).
