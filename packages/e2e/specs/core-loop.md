# Core game loop

One plain question from the board to the scores, and the end of a round: the part every
game repeats. Other kinds of question and other parts of a game have plans of their own
(see [the plans](README.md)); what no plan covers yet is listed under "Not here".

## Scope

- **The main path:** the picker picks a cell, the question is shown, the buzzers open, a
  player buzzes, the host judges, the score moves on every screen, and the turn to pick
  passes to whoever answered right.
- **Wrong answers:** points taken off, the other player let in, nobody winning when
  everyone is wrong.
- **Edge cases:** a false start, two presses at once, nobody pressing, the host ending a
  question early, the host doubling a score, a typed answer.
- **The end of a round:** the results, the ready count, and the next round.
- **Layouts:** the key moments on the phone layout and on a watcher's screen.

**Not here.** In other plans: number answers, questions for everyone and appeals
([question kinds](question-kinds.md)); reconnects, reloads and a muted screen
([reliability](reliability.md)); modules ([modules](modules.md)). In no plan yet: cat in the
bag, auction, no risk, stakes for everyone, lettered options, picture-point answers, the
final round, the end of the game, pauses, the host's tools other than "Edit the board", and
the host-less game.

## Setup

- **The table:** the seed (`tests/seed.spec.ts`) seats DesktopHost, DesktopPlayer,
  PhonePlayer and DesktopWatcher and leaves round 1's board up, every score at 0, with
  DesktopPlayer to pick. "Every screen" means all four.
- **The rules** are a new game's defaults: 25 seconds to buzz in and 25 to answer, false
  starts on with a 3-second lock, a wrong answer costs the price, the first press wins, a
  right answer takes the turn to pick. The host drives every step with "Next".
- **The cell** is Content 100 of the test pack (`fixtures/test-pack/content.xml`): "Text
  only. What is 2 + 2?", answer "4". Round 1 "Basics" has 13 cells; round 2 is "Specials".
- **Labels** in tests come from `en.json`, never from this page.

## Cases

| ID | Case | Expected | Priority | Test |
|---|---|---|---|---|
| TC-01 | A right answer | The question, the buzzers, one winner, the host's verdict; +100 on every screen and the turn to pick moves to the winner | High | `core.spec.ts` |
| TC-02 | Only the picker or the host opens a cell | Another player's or a watcher's click opens nothing; the host may pick for the picker | Medium | `core-loop/only-picker-picks.spec.ts` |
| TC-03 | A wrong answer lets the other player in | −100 for the first, the question stays; after "Next" the other buzzes and scores | High | `core-loop/wrong-answer-lets-other-in.spec.ts` |
| TC-04 | Both players wrong | The question closes by itself with the answer, −100 each, an "Appeal" for both, the turn to pick stays | High | `core-loop/both-wrong-nobody-wins.spec.ts` |
| TC-05 | "Wrong - show the answer" | −100 and the answer at once; nobody else is let in | Medium | `core.spec.ts` |
| TC-06 | A false start | A press before the signal locks the button for 3 seconds and costs nothing; then the player may buzz | High | `core-loop/false-start.spec.ts` |
| TC-07 | Two presses at once | Exactly one winner, the same on every screen; the loser can still buzz after a wrong answer | High | `core-loop/simultaneous-presses.spec.ts` |
| TC-08 | Nobody presses | In a host-driven game nothing ends by itself; the host's "Next" shows the answer, the feed says time's up | Medium | `core-loop/time-runs-out.spec.ts` |
| TC-09 | The host ends a question early, then gives it to a player | The feed's "Give it to…" scores it for the chosen player; the turn to pick stays | Medium | `core.spec.ts` (in part) |
| TC-10 | The host doubles a right answer | "2×" turns the pad into ±200 and scores +200; the next question starts at "1×" | Medium | `core.spec.ts` |
| TC-11 | A typed answer | Only the winner gets the field; the host sees the answer, others see "sent"; the answer clock locks the field, not the question | Medium | `core-loop/typed-answer.spec.ts` |
| TC-12 | The round ends, the next begins | Results and "Ready 0 of 2" on every screen and the host's panel; the host may start before all are ready; round 2's board, scores kept, the lowest score picks first | High | `core-loop/round-ends-next-begins.spec.ts` |
| TC-13 | The phone layout | Seat cards and chat in the "Panel" drawer; the buzzer row, false start, answer field and verdict fit the phone | Medium | `core.spec.ts` (in part) |
| TC-14 | A watcher's screen | Follows every step with no buzzer, no controls and no host's answer card | Medium | `core.spec.ts` (in part) |

Open bugs found while exploring this loop are GitHub issues with the `bug` label, each
pinned where it can be automated (`known-bugs.spec.ts`, and a check in TC-12's test).
