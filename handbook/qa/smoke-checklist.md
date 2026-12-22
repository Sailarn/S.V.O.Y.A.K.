# Smoke checklist

Two quick passes that answer "is the main flow alive?". Each covers one test per core flow,
not the whole suite.

## Before a push: the automated smoke set

Tests tagged `@smoke` in their title, one per core flow:

```sh
pnpm e2e:smoke
```

It runs the same server, app and data as the full suite (see the
[test plan](test-plan.md#environments)), in Chromium and again in WebKit, in about two minutes.

| Flow | Test |
|---|---|
| A question | `core.spec.ts`: picked, buzzed, judged and scored on every screen |
| A round | `core-loop/round-ends-next-begins.spec.ts`: the last question closes the board and the next round begins |
| Joining | `join.spec.ts`: a new public game shows up on an open join screen by itself |
| A whole game | `whole-game.spec.ts`: two rounds, the final and the results, played through on every screen |
| The pack editor | `editor.spec.ts`: a new pack is built, saved and read by the game (Chromium only) |
| Game modules | `moduleGame.spec.ts`: a module cell plays in a real game |
| Media | `preload.spec.ts`: every screen reports when it has loaded the round's media |

## After a deploy: the hosted server

By hand for now, about 5 minutes on a computer and a phone. Only what the hosted server adds
on top of the tested code: the real domain and its HTTPS, the built app, a real network.

1. The start screen shows the new version.
2. The site loads over HTTPS, on the computer and the phone.
3. One real game: the phone joins by QR code, and a question is played and scored.
4. The server's log shows no new errors.

If a step fails, open a
[bug report](https://github.com/Sailarn/S.V.O.Y.A.K./issues/new?template=bug_report.md) and decide
on a rollback before anything else.
