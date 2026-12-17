# Test plans

Written test plans for the end-to-end suite. Each case says what is expected and names the
test that automates it; the core-loop plan does so in one table, the others still case by
case with their steps. How they fit
the rest of the testing: the [test plan](../../../handbook/qa/test-plan.md).

The plans are the record of how the suite was designed. The core-loop plan was explored
live by Playwright's planner agent; the rest were written from the tests that already
covered them. The suite itself is plain Playwright, and a new test needs no agent.

| Plan | Cases | Tests |
|---|---|---|
| [`core-loop.md`](core-loop.md) - one question from the board to the scores, and the end of a round | 14 | `core.spec.ts`, `core-loop/` |
| [`join-and-seats.md`](join-and-seats.md) - making a game, joining, starting, the public list, seats, renaming | 6 | `seed.spec.ts`, `join.spec.ts`, `seats.spec.ts`, `names.spec.ts` |
| [`question-kinds.md`](question-kinds.md) - number answers, questions for everyone, appeals | 3 | `numbers.spec.ts`, `everyone.spec.ts`, `appeal.spec.ts` |
| [`editor.md`](editor.md) - the pack editor and the media editor | 30 | `editor.spec.ts`, `mediaEditor.spec.ts` |
| [`modules.md`](modules.md) - the module test bench, a hostile module, modules in a game and in the editor | 9 | `module*.spec.ts` |
| [`reliability.md`](reliability.md) - preloading, room updates, bad networks, reloads, a muted screen | 6 | `preload.spec.ts`, `updates.spec.ts`, `core.spec.ts`, `sound.spec.ts` |

The seed every plan starts from is [`tests/seed.spec.ts`](../tests/seed.spec.ts): a game of
the test pack on its board, with DesktopHost, DesktopPlayer, PhonePlayer and DesktopWatcher
seated.
