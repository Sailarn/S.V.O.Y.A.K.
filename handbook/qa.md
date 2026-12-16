# How S.V.O.Y.A.K. is tested

For anyone checking the game's quality, or adding to its tests. What is tested at which
level, how the test plans were made, what they found, and what still needs a real phone.
How the code works is in [`architecture.md`](architecture.md).

## What is tested where

| Level | Where | What it proves | Runs |
|---|---|---|---|
| Lint and types | Biome, `tsc` in every package | No `any`, no `!`, one style, the client and server agree on every message | Every push (CI) |
| Unit | Vitest, next to the source, in all five packages | Rules, scoring, pack reading, state, every string in all three languages | Every push (CI) |
| Live server | `packages/server/src/rooms/live/` | A real server on a free port, real WebSockets, several clients at once | Every push (CI) |
| End to end | `packages/e2e`, Playwright: every test in Chromium, the smoke tests in WebKit too | A whole table plays through the real server and app, on desktop and phone layouts | Every push (CI) |
| Load | `packages/server/src/testing/loadGame.ts` | Whole games played by bots against a running server: how many games a machine holds | By hand; results in [`operations.md`](operations.md) |
| Real devices | The checklist below | What a browser on a laptop cannot show | By hand, before a release that touches the phone |

In December 2026 that was over 1,700 unit tests and 66 end-to-end tests, two of them
expected failures that pin open bugs. CI fails on any failing test, and a push to `main`
deploys only when CI passes.

### The end-to-end table

Every test of a game seats four people, each in a browser of their own, named by role and layout:

- **DesktopHost** - 1440 x 900, runs the game.
- **DesktopPlayer** - 1440 x 900.
- **PhonePlayer** - 390 x 844, touch, the phone layout.
- **DesktopWatcher** - 1440 x 900, watches, with no buzzer and no controls.

A check "on every screen" means all four. The app runs in English, and every label a test
looks for comes from the app's own English strings through `t('key')`, never from
test-only markup or text copied into the test. A changed wording therefore breaks no test,
and a missing string does. The suite runs on ports of its own beside `pnpm dev`:

```sh
pnpm e2e                       # the whole suite, headless
pnpm e2e:smoke                 # the six smoke tests, under a minute
pnpm e2e tests/core-loop       # one folder
```

### Smoke tests and WebKit

Six tests are tagged `@smoke`: a question played through, a round ending into the next,
joining an open game, a pack built in the editor and played, a module cell in a real game,
and the round's media preloading. They are the quick check after a change, and they run a
second time in WebKit, Safari's engine and most phones at a table, with the whole table in
it. The editor's test stays out of WebKit: the editor is for Chrome on a computer.

WebKit runs with background blur switched off. A Linux CI runner has no GPU, and WebKit
drawing blur in software can take so long a frame that every click times out waiting for
the page to hold still. A real iPhone draws blur on its GPU, so this hides nothing a player
would see. The WebKit run was checked in Playwright's Linux image as well as on a Mac.

## The test plans

Written test plans live in [`packages/e2e/specs/`](../packages/e2e/specs/). Each case has a
priority, a type (positive, negative, edge), the roles, preconditions, steps with expected
results, and the test that automates it.

| Plan | Cases | Covered |
|---|---|---|
| [Core game loop](../packages/e2e/specs/core-loop.md) | 14 | 11 fully, 3 in part |
| [Joining and seats](../packages/e2e/specs/join-and-seats.md) | 6 | All |
| [Question kinds and appeals](../packages/e2e/specs/question-kinds.md) | 3 | All |
| [The pack editor](../packages/e2e/specs/editor.md) | 30 | All |
| [Game modules](../packages/e2e/specs/modules.md) | 9 | All |
| [Connections, loading and sound](../packages/e2e/specs/reliability.md) | 6 | All |

The core-loop plan was explored live, in four browsers at once, before any test was written
for it. Its section 6 lists what looked wrong. The other five were written from the tests
that already covered them, to give those tests a readable specification.

## How AI is used in QA

The plans and part of the tests were made with
[Playwright's test agents](https://playwright.dev/docs/test-agents) (`.claude/agents/`).
All three start from the seed test (`packages/e2e/tests/seed.spec.ts`), which seats the
table and starts a game.

| Agent | What it does | What it did here |
|---|---|---|
| Planner | Explores the app in a browser and writes a test plan | Played the core loop through all four screens and wrote its 14 cases, with seven suspicions to check |
| Generator | Turns a plan's cases into tests, checking each step live | Wrote the 8 core-loop tests nothing covered (`tests/core-loop/`) |
| Healer | Runs failing tests, finds why, and patches them | Was given three tests broken on purpose, to see how it decides |

What needed a person:

- **The planner** drives one page. Acting as the other three needed its run-code tool, a
  timeout on every snippet (one hung for half an hour without), and an explicit close at
  the end so no browsers stay open.
- **The generator**, as installed, can drive only the host's page, so its first four tests
  had the other people's steps written from the plan rather than played; it was given the
  run-code tool for the rest. The review caught negative checks that ran before the server
  could answer (they would pass whatever the app did), helpers copied between files, and
  abbreviated names.
- **The healer** fixed a wait too short for a 3-second lock and a hardcoded label exactly as
  the committed tests have them. On a correct check of an app bug it did not weaken the
  check, but it parked the whole test as `fixme`. A person keeps the test and pins the bug
  with an expected failure instead (see below).

The rules every agent result goes through:

- A finding is checked against the code before it is called a bug, and its cause is named.
- A generated test is read and adapted, never pasted as it came.
- A failing test is not assumed to be an app bug, nor the app's fault assumed away.
- Agents run only against the local build with throwaway data, never the hosted server.

The rest of the code and tests were also written with an AI assistant (Claude Code), under
the same review.

## What was found

| Finding | Found by | Status |
|---|---|---|
| Emptying the board with "Edit the board" leaves the round stuck: the server only checks for the end of a round when a question closes | Core-loop exploration | Open (major, P2); pinned by an expected failure |
| The host's ready count at the end of a round counts empty seats ("0 of 4" against the stage's "0 of 2") | Core-loop exploration | Fixed; the round-end test checks both counts |
| The buzzer's accessible name before the signal drops its visible label "Buzz in!" (WCAG 2.5.3, Label in Name) | Core-loop exploration, then automation | Open (minor, P2); pinned by an expected failure |
| The "Choosing the next question" mark stays on the round-end screen: the seat cards show the last picker whatever the game shows | Core-loop exploration | Open (trivial, P3); the round-end test checks today's mark |
| Seat cards print a negative score with a hyphen, everything else with a true minus | Core-loop exploration | Fixed; every negative score a test checks expects the true minus |
| A late buzz after the table's 25 seconds still scores | Core-loop exploration | As meant: in a host-driven game the host ends the question |
| A press after "Wrong" but before "Next" is a false start | Core-loop exploration | As meant: the signal comes with "Next" |
| A flaky server test, failing 2 of 6 full runs: its "settled" marker went on another connection and could overtake what it waited for. Sixteen other tests had the same shape, most of them negative tests that could pass without checking anything | A full unit run while writing this page | Fixed: no failure in 14 runs since |

## How bugs are handled

A bug is filed as a GitHub issue with the `bug` label, only once its cause is found in the
code, and in one format: environment, steps, expected, actual, evidence, severity. The
maintainer adds the priority, the cause and the decision.

| Severity | Meaning |
|---|---|
| Critical | A game is lost or can't be played |
| Major | A game can't go on without a workaround |
| Minor | Wrong, but the game goes on |
| Trivial | Looks or reads wrong |

| Priority | When |
|---|---|
| P1 | Before the next release |
| P2 | Soon, or when the area is next touched |
| P3 | Backlog |

The life of a bug: found (by a plan, a test or a player), cause found, filed, triaged
(severity, priority, decision), fixed by a commit that names it, closed. A bug found while
writing a test is filed, never fixed quietly inside the test change.

**Tests tied to bugs.** An open bug that can be automated gets a test of what should happen,
marked `test.fail()`: it passes while the bug is there, and turns red the day the fix lands,
which is the signal to drop the mark and close the issue. Such a test fails on an assertion
with a short timeout, because `test.fail()` does not excuse the test's own timeout. Where the
same test checks things that work, it checks today's wrong behaviour instead, with a comment
naming the bug. A fixed bug keeps its test as a regression test where that is cheap and the
area can break again.

**Done** means: lint, types and every unit and end-to-end test pass in CI; a change on screen
has been looked at in the desktop and the phone layout; a new case in a plan has its test or
says why it is manual; every open bug found has an issue, and a pinning test where it can be
automated.

## After a deploy

The e2e suite runs before every deploy, so after one only what it can't see is checked by
hand, in a few minutes:

- [ ] The start screen shows the new version.
- [ ] The public site loads over HTTPS, on a computer and a phone.
- [ ] One real game: a phone joins by QR code, a question is played and scored.
- [ ] The server's log shows no new errors.

## On a real phone

The e2e suite plays a phone layout in desktop Chromium and WebKit. These need a real device, an
iPhone in Safari and an Android phone in Chrome, at a table with a host on a laptop:

- [ ] **Join** by scanning the host's QR code with the in-app scanner, and by typing the PIN.
      The camera prompt appears once and the room opens.
- [ ] **Sound** starts after the first tap anywhere, with the ringer on and with it off.
      A screen that cannot play sound says so.
- [ ] **Video and audio questions** play inline, not in the system's full-screen player.
- [ ] **The buzzer** answers the touch itself, not the release: press and hold, and the
      press time is the moment the finger landed. A fast double tap neither zooms nor
      counts twice.
- [ ] **The keyboard** for a typed or number answer leaves the field and "Send" in view on
      the smallest phone at hand.
- [ ] **Lock the phone mid-question** for 10 seconds, then for a minute. It comes back to
      the same seat and score without a reload. After the grace time the table sees it as
      away, and the game pauses or passes it as the room's rules say.
- [ ] **Switch networks** mid-game (Wi-Fi to mobile data and back). The game reconnects
      by itself.
- [ ] **A slow mobile network:** the round's media preloads, the seat cards show how far
      each screen has got, and the chat says when it is done and what failed.
- [ ] **A wrong clock:** set the phone a few minutes fast. Press times on the seat cards
      stay plausible and the faster press still wins a race. The app corrects for each
      device's clock, and a laptop alone cannot test this.
- [ ] **Turn the phone** to landscape and back mid-question. Nothing is lost and nothing is
      cut off.
- [ ] **Notch and home bar:** the "Panel" button and the buzzer stay clear of both.
- [ ] **Install** the app to the home screen. It opens full screen and still joins by link.
