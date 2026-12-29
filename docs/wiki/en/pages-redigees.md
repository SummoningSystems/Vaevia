---
title: Written pages
summary: How these pages are written, checked and corrected, and what keeps them from growing old in silence.
group: The Wiki
order: 60
aliases: [written pages]
---
The cards of the Wiki say what exists: a command, a table, a setting. They do not say how things work together, nor why. Written pages do that. They are Markdown files of the code repository, written by the agent and committed with the code they explain. ^[cli/pages.ts:1-8]

Values stay on the cards, where the exporter reads them. A page points to the card rather than copying a figure that will change.

## The trouble with prose

A generated text becomes wrong as soon as the code changes, and nothing shows it. Four mechanisms answer that.

```mermaid
flowchart LR
  page[Page] -->|cites| code[Lines of code]
  code --> verif{Same fingerprint?}
  verif -->|yes| ok[Page up to date]
  verif -->|same text, further down| suit[Numbers follow]
  verif -->|no| alerte[“To reread” banner]
```

**Each passage cites its source.** A file and lines, at the end of the sentence they support. The code itself is never sent to the server, only the path and the numbers. ^[cli/pages.ts:9-11]

**The cited code is watched.** [`vaevia pages seal`](#commandes--pages-seal) records the fingerprint of the cited lines. If the block only moved within the file, the numbers follow. If it changed, the page carries a banner until it is reread. ^[cli/pages.ts:92-106]

**A source that cannot be found blocks publishing** when the page was never checked. A page already checked is published with its banner: a renamed file must not prevent sending the rest. ^[cli/pages.ts:96-98; cli/pages.ts:155-157]

**Disagreements are shown.** When two sources contradict each other, the page does not choose in silence. It shows them side by side, and the point joins “To approve”, where the team settles it with the usual buttons. ^[site/build.js:320-332]

## The health check

[`vaevia pages check`](#commandes--pages-check) goes over the whole: broken links, pages nothing leads to, parts without a source, subjects named but never written, code names cited everywhere without an explanation, folders nothing mentions. ^[site/pages.js:244-306; cli/pages.ts:205-213] It is the agent's work list for the next time.

A subject that has no page yet is written between double brackets. It appears dotted instead of breaking a link. ^[site/pages.js:15-16]

## Checking that a source says what the page states

The check sees that a source exists, not that it proves the sentence. So [`vaevia pages sources`](#commandes--pages-sources) puts each sentence next to the lines it cites, in several parts when the page is long. The agent rereads them, corrects, then seals the page. ^[cli/pages.ts:252-257]

The seal names the commit only if the code reread is already in it. Otherwise, the link to the source would lead to other lines. ^[cli/pages.ts:312-314]

## A good answer becomes a page

When feedback asks for an explanation, the agent's answer would get lost in a thread. If it can help others, the agent adds it to a page, notes the id of the feedback in the header, and replies with one sentence that names the page. ^[methode/METHODE.md:442]

## What the agent does not decide

Each page is marked as written by the agent and carries the same “Feedback” button as the cards, on the page and on each part. A seal says that the page was reread against the code, not that the team approved it. ^[cli/pages.ts:282-284]

Without the `publier.pages` key in `.outil.json`, nothing is read or published: that is the setting for a project whose code must not be described. ^[cli/pages.ts:6-7]

Next: [how pages reach the Wiki](publication.md).
