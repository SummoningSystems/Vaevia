---
title: Accounts and sessions
summary: Coming in through an invitation link, staying signed in, and why the Wiki can have its own address.
group: Access
order: 70
aliases: [invitation]
---
You do not sign up, you are invited. The invitation link creates the account at the moment it is used, in one transaction: it works once only, even when opened in two tabs. ^[serveur/src/base.ts:411-436]

## Staying signed in

A session lasts 30 days. When it is used with less than 15 days left, it starts again for 30. ^[serveur/src/base.ts:54-58; serveur/src/base.ts:311-321] Someone who comes back every week is never signed out; a forgotten browser is, after a month.

Lost access is recovered through a sign-in link, valid for 7 days and once only. ^[serveur/src/base.ts:59; serveur/src/base.ts:437-445] Since it opens the **whole** session of the account, a maintainer can only create one for a member whose projects they all manage. Otherwise they would get into a project that is not theirs. ^[serveur/src/base.ts:446-452] The rule is checked again when the link is used, because rights may have changed in between. ^[serveur/src/base.ts:453-463]

Disabling an account is enough to close it everywhere: a disabled account has no role left. ^[serveur/src/base.ts:244-252]

## A request coming from another site

The browser may attach the cookie to a request started by another page. So every write made with a cookie must carry the `X-WDD: 1` header and come from the right origin. An agent has no cookie and is not concerned. ^[serveur/src/auth.ts:107-116]

On a local network over http, the server also accepts the address it was reached by. Without that, a change of the machine's IP address prevented anyone from signing in. ^[serveur/src/auth.ts:118-130]

## The Wiki on its own address

The Wiki displays data coming from a project. The [`WDD_URL_PAGES`](#reglages--WDD_URL_PAGES) setting serves it under another host name, with its own session, limited to a single project: the main session is worth nothing there, and neither is an agent token. ^[serveur/src/auth.ts:1-3; serveur/src/auth.ts:72-82] Going from one host to the other uses an entry token, valid for 60 seconds and once only. ^[serveur/src/base.ts:55; serveur/src/http.ts:897-923]

## What the database contains

Everything that opens an access is stored hashed: sessions, invitations, tokens. Two secrets stay readable, because the server has to use them: the one of the forge's webhook, and the messaging address with its secret. ^[serveur/src/base.ts:6-8; serveur/src/forge.ts:29-46] So a backup is kept like a secret; if a copy is lost, those two are renewed. ^[serveur/src/sauvegarde.ts:10-11]

The columns are on the cards [sessions](#tables--sessions), [invitations](#tables--invitations) and [jetons](#tables--jetons) (tokens). Agent tokens have [their own page](appairage.md).
