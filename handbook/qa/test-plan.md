# Test plan

How S.V.O.Y.A.K. is tested: what is covered, at which level, against what environment, and
when a change is ready to ship. The cases are in [test cases](test-cases.md), the quick
checks in the [smoke checklist](smoke-checklist.md), the few checks by hand
[below](#manual-checks), and open bugs in
[GitHub issues labelled `bug`](https://github.com/Sailarn/S.V.O.Y.A.K./issues?q=label%3Abug).

## Scope

In scope, by risk:

| Area | Why it matters | Level |
|---|---|---|
| The core loop: pick, read, buzz, judge, score | Every game is this, over and over | E2E, unit, live server |
| Rounds and the final | A game has to reach its end | E2E (a whole short game: both rounds, the final and the results), unit and live server (every round and the final) |
| Buzzer fairness | The faster press must win, whatever each device's clock says | E2E (presses at once, a phone clock five minutes slow, a touch that buzzes as it lands), unit, live server |
| Joining and seats: link, PIN, QR code, reconnecting | A player who can't get in or back in ends the evening | E2E (the room's QR code read back, and scanned by the join screen through a fake camera; a dropped connection), live server |
| Packs: reading `.siq` files and the pack editor | A pack that reads wrong spoils a whole game | Unit, E2E |
| Media and preloading | Questions are pictures, sound and video on a phone's network | E2E (a slow mobile network, video inline on a phone, sound after a tap) |
| Game modules | Code from outside runs in every browser at the table | E2E with test modules (a hostile one included), unit. The official modules live in repos of their own, each with quick checks of its own (`node --test .tests/module.test.mjs`); the e2e plays them too where they are checked out beside this repo (`../svoyak-modules`, or `SVOYAK_MODULES_DIR`), and skips them elsewhere, as in CI |
| Three languages | Ukrainian, Russian and English are all first-class | Unit (every key in all three) |
| Server limits and capacity | One process holds every room | Unit (limits), load test |

By hand, because no test can reach them: a real phone's keyboard and notch, and installing
the app. See [manual checks](#manual-checks).

The hosted server has a check of its own, the Live check workflow
(`.github/workflows/live-check.yml`), daily and after each deploy: bots play one whole game of
the short pack in a private room (`packages/server/src/testing/loadGame.ts`, which fails when
a game doesn't reach its end), then a desk's and a phone's browser open the app
(`packages/e2e/live/`, `pnpm e2e:live`). What it can't see, a real game on a real phone, stays
in the [after-deploy check](smoke-checklist.md#after-a-deploy-the-hosted-server), by hand.

## Levels

| Level | Where | What it proves |
|---|---|---|
| Lint and types | Biome, `tsc` in every package | No `any`, no `!`, one style; the client and server agree on every message |
| Unit | Vitest, next to the source, in every package but `e2e` | Rules, scoring, pack reading, state, every string in all three languages |
| Live server | `packages/server/src/rooms/live/` | A real server on a free port, real WebSockets, several clients at once |
| End to end | `packages/e2e`, Playwright | A whole table plays through the real server and app, on desktop and phone layouts |
| Load | `packages/server/src/testing/loadGame.ts` | Bots play whole games against a running server: how many games one machine holds. Run when the server or its machine changes; the results are in [`operations.md`](../operations.md) |
| Manual | [Manual checks](#manual-checks) | What a browser driven by a test cannot reach |

Every end-to-end test of a game seats four people, each in a browser of their own:

- **DesktopHost** - 1440 x 900, runs the game.
- **DesktopPlayer** - 1440 x 900.
- **PhonePlayer** - 390 x 844, touch, the phone layout.
- **DesktopWatcher** - 1440 x 900, watches, with no buzzer and no controls.

The app runs in English, and every label a test looks for comes from the app's own strings
through `t('key')`, never from test-only markup. A changed wording breaks no test; a missing
string does.

## Environments

| Environment | Used for | Data |
|---|---|---|
| Local, `pnpm e2e` | Writing and debugging tests | A server and app on ports of their own (7788, 5174), beside `pnpm dev`; a data folder in the system's temp folder, emptied as the server starts. Parts of the suite can run at once: give each a slot (`SVOYAK_E2E_SLOT=1 pnpm e2e --shard=1/2`), which moves its ports and its data |
| GitHub Actions, `CI` workflow; the e2e in three parts (`--shard`), each on its own machine at once | Every push to `main` and pull request into it, and on demand | Fresh each run |
| The hosted server | The Live check workflow, daily and after each deploy; the [after-deploy check](smoke-checklist.md#after-a-deploy-the-hosted-server) by hand; the load test when its machine changes | Real players; the Live check opens one private room a run, which ends like any game |

Browsers: every test in Chromium, and the [smoke tests](smoke-checklist.md) and the phone's own
checks (tagged `@phone`) again in WebKit, Safari's engine. The phone checks that need what only
Chromium has (its DevTools protocol for touch and a slow network, its fake camera) stay in
Chromium. The pack editor's smoke test stays out of WebKit, because the editor is for
Chrome on a computer. WebKit runs with background blur switched off: a Linux CI runner has
no GPU, and blur drawn in software makes every click time out. A real iPhone draws it on its
GPU, so this hides nothing a player sees.

A small screenshot set (`visual.spec.ts`, `pnpm e2e:visual`) keeps pictures of the menu, the
lobby and the board, in the desktop and phone layouts, in Chromium and WebKit. Pictures differ
from one system to another, so it runs on a Mac only, never in CI; a change meant to show is
taken again with `--update-snapshots` and looked at in the diff.

The end-to-end app runs from Vite's dev server, where the service worker is off. Installing
the app is one of the [manual checks](#manual-checks).

## Test data

- The test pack is built from its sources in `fixtures/test-pack/` before each run: every
  question type the game plays, with media of its own.
- Game modules for the tests, a hostile and a broken one among them, are in
  `packages/e2e/fixtures/`.
- Each test makes its own room; the server's data folder is emptied at the start of a run.
- The server's per-address limits are off in the e2e run (the unit tests check them), and a
  dropped player counts as away after 5 seconds instead of a minute.

## Manual checks

Kept to what a test can't reach, each done once and again only after a change to what it
depends on. On an iPhone in Safari and an Android phone in Chrome; if a check fails, open a
[bug report](https://github.com/Sailarn/S.V.O.Y.A.K./issues/new?template=bug_report.md).

- **The keyboard,** after a change to the phone layout or the answer field: the on-screen
  keyboard for a typed or number answer leaves the field and "Send" in view on the smallest
  phone at hand.
- **The notch and home bar,** after a change to the phone layout: the "Panel" button and the
  buzzer stay clear of both.
- **Installing,** after a change to the app's manifest or service worker: the app installs to
  the home screen, opens full screen and still joins by link.

## Entry and exit criteria

A change is ready to merge when:

- `pnpm check:ci`, `pnpm audit`, `pnpm typecheck` and `pnpm test` pass, and the end-to-end
  suite passes in both browsers (CI runs all of them).
- A change on screen has been looked at in the desktop and the phone layout.
- A new case in the [test cases](test-cases.md) has its test, or is one of the manual checks.
- Any new bug found has a GitHub issue (bug template, with severity and priority labels) and,
  where it can be automated, a test that pins it with its issue number.

An open bug is pinned by a test marked `test.fail()`, which passes while the bug exists.
When the bug is fixed the test fails, which is the signal to remove the mark and close the
issue. Such a test fails on an assertion with a short timeout, because `test.fail()` does
not excuse the test's own timeout. Where the same test also checks something that works, it
asserts today's wrong behaviour instead, with a comment naming the bug
([#4](https://github.com/Sailarn/S.V.O.Y.A.K./issues/4)). A fixed bug keeps
its test as a regression test.

## Defect management

Severity describes the impact; priority describes how soon to fix it.

| Severity | Meaning |
|---|---|
| Critical | A game is lost or can't be played |
| Major | A game can't go on without a workaround |
| Minor | Wrong, but the game goes on |
| Trivial | Looks or reads wrong |

| Priority | Meaning |
|---|---|
| P1 | Fix before the next release |
| P2 | Fix soon, or when the area is next touched |
| P3 | Backlog |

Why this scale:

- **Both axes are kept.** Many solo projects keep only one, because the same person rates
  both. Here they differ often enough to matter:
  [#1](https://github.com/Sailarn/S.V.O.Y.A.K./issues/1) is Major, since the round stays
  stuck, but P2, because a host has to empty the board by hand to meet it and there is a
  workaround.
- **Severity has four levels**, a common size that needs no trimming.
- **Priority has three levels.** "Fix when the area is next touched" and "backlog" would mean
  the same thing for a single maintainer. RecipAI started with four and merged those two on
  2026-12-16; this project uses three from the start.
- The person who files a bug sets its severity. The maintainer sets its priority and gives a
  reason when the two don't line up.
- Labels on GitHub match the scale: `severity: critical|major|minor|trivial` and
  `priority: P1|P2|P3`. They all exist even when no open issue uses one. RecipAI uses the
  same levels and labels, with severity meanings written for its data and flows.

Each bug is a GitHub issue from the bug template: environment, steps, expected and actual
result, evidence and severity. The maintainer adds the priority, the cause and the
decision, and the labels `severity: …` and `priority: …`. A bug is filed once its cause is
found in the code, and fixed by a commit that names it; a bug found while writing a test is
never fixed quietly inside the test change.

## How AI is used in QA

The core-loop plan and part of the tests were made with
[Playwright's test agents](https://playwright.dev/docs/test-agents), defined in
`.claude/agents/`. Every agent starts from `packages/e2e/tests/seed.spec.ts`, which seats
the table and starts a game of the test pack.

| Agent | What it does | Used here |
|---|---|---|
| Planner | Explores the running app and writes a plan of scenarios | Played the core loop on all four screens and wrote a plan, kept as generated in [`packages/e2e/specs/`](../../packages/e2e/specs/). On the way it found five bugs, now issues [#1](https://github.com/Sailarn/S.V.O.Y.A.K./issues/1) to [#5](https://github.com/Sailarn/S.V.O.Y.A.K./issues/5) |
| Generator | Records tests from a plan, step by step in a live browser | Wrote the core-loop tests nothing covered (`tests/core-loop/`) |
| Healer | Runs failing tests, debugs them and proposes fixes | Tried on tests broken on purpose |

The planner and generator drive one page as installed. The other three people at the table
need their run-code tool, with a timeout on every snippet.

A person reviews everything an agent produces before it is committed:

- **Findings are checked against the code.** A bug is filed only after its cause is found.
- **Generated tests are adapted, not pasted.** A negative check that runs before the server
  could answer passes whatever the app does; such checks, copied helpers and short names
  were rewritten.
- **A failing test is not assumed to be an app bug,** nor the app's fault assumed away. When
  the healer met a real app bug, it parked the test as `fixme`; the test was kept and the
  bug pinned with `test.fail()` instead.

Limits the agents work within:

- They only use the local build and its throwaway data. The hosted server is never touched;
  only the Live check workflow, which the owner set up, plays on it.
- Each agent closes its browsers when it finishes, also when it stops early on an error.

The rest of the code and tests were also written with an AI assistant (Claude Code), under
the same review.

## Risks

- **Timing.** The game runs on timers: a 3-second lock after a false start, a grace time
  before a dropped player counts as away. Tests wait for what the screen shows, and the e2e
  server shortens the grace time. A fixed wait is used only to show that time passing
  changes nothing.
- **Many browsers per test.** Each test is a whole table, so the suite runs one test at a
  time, locally and in CI.
- **Several connections.** A server test that waits for a message must mark "settled" on the
  same connection it waits on; a marker sent on another one can overtake it and let a
  negative test pass without checking anything.
