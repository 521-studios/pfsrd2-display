# pfsrd2-display and the Rules Reference: lane document

For anyone who picks up a ticket here with no history. Encounter Builder has its own: `docs/LANE.md` in
`encounter-builder-web`.

Checked on 2027-01-02 against `main` at `7510209e290d87fdc32e2f2477c6c153ede65b83`, which is also what production and
staging run. To see what production runs now:

```bash
gh run list --workflow deploy.yml --event workflow_dispatch --limit 5 --json headSha,conclusion,createdAt
```

Ticket ids like `q0bjn` are in the studio's ticket store (`bd show bd_521Studios-q0bjn`), which is private. This repo is
public: see [What stays out of public text](#what-stays-out-of-public-text).

## One repo, two things

| | Where | How it reaches people |
|---|---|---|
| **The library**: stat blocks, item and rules cards, search boxes, template picker, licences | `src/`, `styles/index.css` | Each app pins a commit. Nothing changes for an app until it takes a new one |
| **The Rules Reference**, display.pfsrd2.521studios.com | `dev/` | Staging on every merge, production by hand |

A change in `src/` therefore goes live in the Rules Reference first, and in each app when its pin moves.

Pins on 2027-01-02:

| App | Commit |
|---|---|
| encounter-builder-web | `9a3e7b6085da3d177882f002384f9eb233deb584` |
| monster-lab (`web/`) | `27962e26fc1909dfee91538cc0c04b6815d0edf6` |
| party-treasure-web | `6e687bd6af3a3492b66c3fabb40dd0e5df26a279` |
| lets-roll | `b8f0943167ac2d06522a63a3436810918e43f83f` |

Not ours: the rules data and its API (pfsrd2-data-api, pfsrd2-automation, the pfsrd2 parser), CloudFront and DNS
(infra-frontend), sign-in (auth-service), the shared header, colors and "isn't open yet" page (the `access` package),
Monster Lab's creatures (monster-lab), applying a template or a rune (the data API does it; we draw the answer).

## Where to read how it works

- `CLAUDE.md`: every prop, the search state, editing, highlighting, CSS classes. It's the reference for apps that use
  the library.
- In `521-architect/docs/architecture/`: `rules-search.md` (the search page), `lab-creatures-elsewhere.md` (Monster Lab
  in other apps, and this site's sign-in), `content-ref.md`, `entry-ids.md`, `admin-app.md` section 3 (the app menu and
  closed apps), `light-dark.md`, `sso.md`.

### What the code doesn't say plainly

- **The library never fetches by itself and never rolls dice.** The app passes functions in. Keep it so.
- **`dist/` isn't in git.** `prepare` builds it when an app installs the package, so a build that fails breaks the app's
  `npm ci`. Everything `dist` needs at build time is in `devDependencies`; `markdown-it` is built into it, so an app
  gets a new version of that only by moving its pin.
- **Patch paths are JSON Pointers by position.** An app that removes or reorders parts of a creature must fix the
  pointers it passes too.
- **Two entries can share a game id.** Open a pick by `entryKey(row)`, never by `row.game_id`.
- **The site works with no account.** Someone signed out asks auth-service only for the public list of apps. Nothing may
  wait for sign-in, and nobody is sent to a login unless they press Sign in.
- **The sign-in client and the API paths** come from `deploy.yml` at build time. A local build without
  `VITE_OIDC_AUTHORITY` and `VITE_OIDC_CLIENT_ID` has no Sign in at all.
- **The edition toggle hides nothing.** It picks which half of a pair leads.

## Devon's decisions

- **Display reads like the books and AoN.** When AoN and the printed book differ, the book wins (2026-12-22).
- **Every printed option is offered and applies as printed** (2026-12-27). Say plainly in the PR if one is dropped.
- **One general search**, filtered by type, level and trait (2026-12-31): "you can inspire yourself with the aon search,
  but I'm not looking to recreate that directly". The toggle starts on Remastered.
- **Versions of an item are stacked**, never in a dropdown. The description comes after the stat block (2026-11-10).
- **Monster Lab creatures have their own search**, not mixed with the published ones (2026-12-23).
- **The Rules Reference is open to everyone on opening day** (2027-01-01).
- **Show who is signed in** (2027-01-02): "when you are logged in, rules reference doesn't show it".
- **One header for every app** ("Yes, build it"), **the shared dark and light colors** ("Yes, use these"), **follow the
  device**, with one choice on the account page, and **the system font** everywhere (all 2027-01-02).
- **"License"**, American spelling, in everything people read (2027-01-02). Addresses may keep the old one.
- The release tag is "(Beta)".
- No pictures from Paizo until they're cleared. `imageBaseUrl` does nothing today.
- No external review bots. `.reviewers/` holds our own.

## Traps

- **An element in `assert.equal`** makes a failing test print React's whole tree and eat gigabytes. Use
  `assert.ok(a === b)`. A guard is in `test/support`; on the shared box cap the memory as well, as below.
- **The package tests read `dist/`.** `npm ci` builds it; after that, or in a worktree that borrows `node_modules`, run
  `npm run build` before the tests.
- **Colors.** `styles/index.css` has its own set today. From #196 on it takes the shared names, and follows the device.
- **Vite's dev server keeps old CSS** after a `git stash` or a branch switch. Start it again with `--force`.
- **The data API refuses a search text over 200 characters.** Every search box needs `maxLength`.
- **Merging a PR deletes its branch, and GitHub closes PRs based on it.** Point them at `main` first.
- **Two open pages renew the sign-in separately.** That's an open fault, `0afd0`, and it now matters in production too.
- **An open entry covers the page on a phone.** A message has to sit above it, at the foot, to be seen.

## Before a merge

The PM merges; nobody else does.

```bash
npm ci
npm run build            # the library
npm test
VITE_OIDC_AUTHORITY=https://auth.staging.521studios.com VITE_OIDC_CLIENT_ID=rules-reference-web-staging \
  npm run build:site     # the Rules Reference, into dist-site/
```

On the shared box put `systemd-run --user --scope -q -p MemoryMax=2G -p MemorySwapMax=0 nice -n 19` in front of each,
at most two at a time.

To look at it with staging's data:

```bash
HARNESS_API_TARGET=https://display.pfsrd2.staging.521studios.com npm run dev     # http://localhost:5173
DISPLAY_BASE_URL=http://localhost:5173 npm run e2e                               # the browser tests, against it
```

Then:

1. CI is green on the exact head you name.
2. Someone who didn't write it has read it. Docs are the only exception.
3. Anything visible has a design PASS on that head: 1440 and 390 wide, and 320 if it touches the bar. From #196 on, dark
   and light.
4. Sign-in and the app menu are read by whoever owns auth-service.
5. A changed export, prop or class name is in `CLAUDE.md`, and the four apps' owners know before the merge.
6. A change to Markdown or a card: compare the published entries before and after. They shouldn't change unless meant to.

## Releasing

1. A merge to `main` goes to staging. Check that the deploy run and the "Staging E2E" run after it are green, then look
   at the page.
2. Production needs Devon's yes, through the PM, who starts "Deploy pfsrd2-display" with `production`. It takes the tip
   of `main`.
3. Afterwards, signed out: the page opens, a search finds a creature, an item and a spell, a stat block opens, a template
   applies, and Sign in leads to the login and back.
4. Tell the apps the commit if they were waiting for it.

**Going back:** revert and deploy `main` again. Each build is also in the site's bucket under its commit; `current/` is
what's served, so copying an older one over it and clearing CloudFront's `/` and `/index.html` is the quick way. For an
app that took the library: move its pin back.

`9ea25c5f73a0b269785a741d005893dcf215b789` is the last version without sign-in and without the menu that follows who can
see what.

## What is waiting

State on 2027-01-02. Each ticket has a handoff comment with the details and next steps in order.

### Blocks the opening: #196

Draft, branch `feat/header-and-colors`, head `6fb223fbed3384f981032bd4cacb2563bb28e213`, one commit ahead of what #195
merged; merges with `main` without conflict. Tickets `q0bjn`, `vdsu5`, `1lp8v`, `j52f2`.

**Built**
- the shared header from `access` (pinned at `f5cb10fb24a180dc4836b5111e90c095ad4ce49f`), with the app menu and the
  account picture, in place of this site's own bar and menus;
- every color on the site and in the library by its shared name, dark and light, following the device. Print is always
  dark on white;
- a quiet check: someone signed in at another 521 app shows as signed in here without a click. It's asked once per tab,
  in a hidden frame, after the page has loaded, and sends nobody to a login.

**Checked** by its author only: all unit tests, CI, and a build in the browser. Each kind of page except one, dark and
light, 1440 and 390: no text under 4.5:1, nothing wider than the screen. The quiet check worked against staging's real
sign-in, and showed the person after 1.6 s.

**Not checked**
- an affliction's page (curse or disease), in any color: no name in the test list matched one;
- the picture failing to load, and a person with an uploaded picture rather than a Gravatar;
- the quiet check in a browser that blocks third-party or all storage (`eupk9` is an older fault there);
- any app that uses the library with the new colors.

**To do, in order**
1. A note in `README.md`: an app without a light version must say `:root { color-scheme: dark }`, or it gets the light
   colors when it takes this version. Let's Roll has no such line as far as I found.
2. Look at one affliction, dark and light, at both widths.
3. An independent reader: the colors in `styles/index.css`, `dev/auth.js` (`quietSignIn`, `inQuietFrame`,
   `answerQuietly`) and `dev/seen.js`.
4. Design looks at the exact head, and answers two questions: page text stays 14px, where the header's general line says
   16px; and "· open" on the chosen row is plain text, because the link color there is just under 4.5:1 in light.
5. The owner of auth-service reads the quiet check.
6. Merge request to the PM. On staging: signed out, signed in, and signed in only at another app.
7. **Devon sees it before production.**

Still Devon's own: signing in for real on the production site (`1lp8v`). Only the signed-out side was checked there.

### Also open

- **#190**, crossed-out Strikes are struck through and never roll: head `f35aa540a3e3710a7a5011d658fe6be2a565edc3`,
  based on `main`, six commits behind, no conflict. Reviewed, CI green, design PASS at that head. After #196, merge
  `main` in and look at a crossed-out Strike in light too. `fc82.111`.
- **Move the apps' pins** to `27962e26fc1909dfee91538cc0c04b6815d0edf6` or later: Encounter Builder, Party Treasure and
  Let's Roll. Monster Lab is there. `h9xdj`.
- **#8** is Renovate's own setup PR, never taken up.
- Small ones, good for a cheap model: `2h4fz`, `76pyg`, `6odo5`, `dmzh`,
  `2hdbh`, `8rdr5`, `voof7`, `qh03z`.

## What stays out of public text

PRs, commits, comments and this file are public. These go in a ticket instead: a security fault that isn't fixed in every
app yet and how to reproduce it, login names, where secrets are kept, account numbers, function URLs, why a limit was set
where it is, and the text or art of a published book beyond what the rules data already shows.

The staging logins and staging's habits are in the ticket "Encounter Builder and Rules Reference: private notes for
workers" (`bd_521Studios-zca2f.1`).
