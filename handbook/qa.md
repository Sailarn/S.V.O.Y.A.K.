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
| End to end | `packages/e2e`, Playwright, Chromium | A whole table plays through the real server and app, on desktop and phone layouts | Every push (CI) |
| Load | `packages/server/src/testing/loadGame.ts` | Whole games played by bots against a running server: how many games a machine holds | By hand; results in [`operations.md`](operations.md) |
| Real devices | The checklist below | What a browser on a laptop cannot show | By hand, before a release that touches the phone |

In December 2026 that was over 1,700 unit tests and 63 end-to-end tests. CI fails on any
failing test, and a push to `main` deploys only when CI passes.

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
pnpm e2e tests/core-loop       # one folder
```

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

## How the plans and tests were made

With [Playwright's test agents](https://playwright.dev/docs/test-agents) (`.claude/agents/`):
a planner explores the app and writes a plan, a generator turns a plan's cases into tests,
and a healer debugs failing tests. All three start from the seed test
(`packages/e2e/tests/seed.spec.ts`), which seats the table and starts a game.

What each did here, and what needed a person:

- **Planner.** Played the core loop through all four screens and wrote the 14 cases, with
  seven suspicions to check. It drives one page; acting as the other three needed its
  run-code tool, a timeout on every snippet (one hung for half an hour without), and an
  explicit close at the end so no browsers stay open.
- **Generator.** Wrote the 8 core-loop tests nothing covered (`tests/core-loop/`). As
  installed it can drive only the host's page, so its first four tests had the other
  people's steps written from the plan rather than played; it was given the run-code tool
  for the rest. Every test was then reviewed by hand. The review caught negative checks
  that ran before the server could answer (they would pass whatever the app did), helpers
  copied between files, and abbreviated names.
- **Healer.** Given three tests broken on purpose, without being told how: a wait too short
  for a 3-second lock, a hardcoded label, and a correct check of an app bug. It fixed the
  first two exactly as the committed tests have them. On the third it did not weaken the
  check; it marked the test `fixme` and named the bug. But that skipped the whole
  round-end test to park one check. A person would split the check into a test of its
  own. A healer's patch is reviewed before it stays, above all when it decides the app
  is at fault.

## What was found

| Finding | Found by | Status |
|---|---|---|
| Emptying the board with "Edit the board" leaves the round stuck: the server only checks for the end of a round when a question closes | Core-loop exploration | Open |
| The host's ready count at the end of a round counts empty seats ("0 of 4" against the stage's "0 of 2") | Core-loop exploration | Open |
| The buzzer's accessible name before the signal drops its visible label "Buzz in!" (WCAG 2.5.3, Label in Name) | Core-loop exploration, then automation | Open |
| The "Choosing the next question" mark stays on the round-end screen | Core-loop exploration | Open |
| Seat cards print a negative score with a hyphen, everything else with a true minus | Core-loop exploration | Open |
| A late buzz after the table's 25 seconds still scores | Core-loop exploration | As meant: in a host-driven game the host ends the question |
| A press after "Wrong" but before "Next" is a false start | Core-loop exploration | As meant: the signal comes with "Next" |
| A flaky server test, failing 2 of 6 full runs: its "settled" marker went on another connection and could overtake what it waited for. Sixteen other tests had the same shape, most of them negative tests that could pass without checking anything | A full unit run while writing this page | Fixed: no failure in 14 runs since |

## On a real phone

The e2e suite plays a phone layout in desktop Chromium. These need a real device, an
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
