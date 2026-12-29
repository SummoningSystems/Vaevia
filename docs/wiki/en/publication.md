---
title: From publishing to the page
summary: What happens between “vaevia publish” and the updated Wiki in the browser.
group: The Wiki
order: 50
aliases: [publishing]
---
Publishing rebuilds the whole Wiki from the project. Nothing is merged with the online version: only the [feedback](retours.md) survives, because it is kept elsewhere. ^[methode/METHODE.md:30]

```mermaid
flowchart TD
  pub[vaevia publish] --> notes[dated notes]
  pub --> exp[project exporter]
  exp --> data[data.json]
  pages[written pages] --> data
  notes --> srv[Server]
  data --> srv
  srv --> bjs[site/build.js]
  bjs --> page[page.html]
```

## On the code machine

[`vaevia publish`](#commandes--publish) first checks that the exporter can be run: a refused program must not leave already sent notes behind it. ^[cli/publier.ts:192-195] It then deletes the previous `data.json`. Without this detail, an exporter that writes nothing would publish the last run again. ^[cli/publier.ts:196-200] The [written pages](pages-redigees.md) are added at this point, whatever the exporter's language. ^[cli/publier.ts:202-209]

With `--if-changed`, nothing is sent if the data is identical to the last build, the export date aside. ^[cli/publier.ts:210-215]

Publishing runs a command written in the repository, like `npm run`. So do not publish from a repository whose `.outil.json` you have not read. ^[cli/publier.ts:12-13]

## On the server

Each upload gets a number and its own folder. `build.js` runs in a separate process, two minutes at most. If it refuses the data, the folder is deleted, the agent gets the reason and the previous page stays online. ^[serveur/src/builds.ts:164-190]

The previous build is given to `build.js`, which derives the “Changes” tab from it. That comparison is computed, never written by hand. ^[serveur/src/builds.ts:178-182]

After the build, the server looks for open feedback whose item no longer exists. A rename would detach feedback without anyone seeing it: the agent is told in the answer. ^[serveur/src/builds.ts:104-107; serveur/src/builds.ts:150-162]

## How many versions are kept

The number is a setting, [`WDD_BUILDS_GARDER`](#reglages--WDD_BUILDS_GARDER). Builds cited by feedback that is still open are kept too: the version someone reacted to can always be seen again. ^[serveur/src/builds.ts:74-86]

## The page of an external tester

An outside person does not get everyone's page with hidden tabs. The server builds another one, from data reduced to their tabs, without notes or changes. ^[serveur/src/builds.ts:251-274] Links to a removed tab disappear too, because their label would name a hidden card. ^[serveur/src/builds.ts:229-249]

The filter removes whole tabs, not free text that mentions a hidden tab. ^[serveur/src/builds.ts:229-231] No tab is open unless it is ticked, and the interface points out the [written pages](pages-redigees.md), which explain how things work inside and name files. ^[serveur/src/builds.ts:218-219]
