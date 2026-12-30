# Test cases

The game's main flows as test cases, each with the Playwright test in `packages/e2e/tests/`
that runs it on every push. Every case here is automated; a case covered only in part says
so. What no case covers yet is listed at the end. How the levels, environments and bugs work
is in the [test plan](test-plan.md).

**Setup for every case.** The seed (`tests/seed.spec.ts`) makes a game from the test pack
(`fixtures/test-pack/content.xml`), seats DesktopHost, DesktopPlayer, PhonePlayer and
DesktopWatcher, and leaves round 1's board up with every score at 0 and DesktopPlayer to
pick. "Every screen" means all four. The rules are a new game's defaults: 25 seconds to buzz
in and 25 to answer, false starts on with a 3-second lock, a wrong answer costs the price,
the first press wins, a right answer takes the turn to pick, and the host drives every step
with "Next". Most cases use Content 100: "Text only. What is 2 + 2?", answer "4".

## The core loop

One plain question from the board to the scores, and the end of a round.

| ID | Case | Expected | Test |
|---|---|---|---|
| TC-01 | A right answer | The question, the buzzers, one winner, the host's verdict; +100 on every screen and the turn to pick moves to the winner | `core.spec.ts` |
| TC-02 | A player who isn't picking, or a watcher, clicks a cell | Nothing opens; the host may pick for the picker | `core-loop/only-picker-picks.spec.ts` |
| TC-03 | A wrong answer | −100, the question stays; after "Next" the other player buzzes and scores | `core-loop/wrong-answer-lets-other-in.spec.ts` |
| TC-04 | Both players wrong | The question closes by itself with the answer, −100 each, an "Appeal" for both, the turn to pick stays | `core-loop/both-wrong-nobody-wins.spec.ts` |
| TC-05 | "Wrong - show the answer" | −100 and the answer at once; nobody else is let in | `core.spec.ts` |
| TC-06 | A press before the signal | The button's name starts with its label, "Buzz in!" (`board.buzz.armed`) (bug #3); it is only an outline until the buzzers open, then filled; the press is a false start: the button locks for 3 seconds and costs nothing; then the player may buzz. A pause holds the lock still | `core-loop/false-start.spec.ts` |
| TC-07 | Two presses at once | Exactly one winner, the same on every screen; the loser can still buzz after a wrong answer | `core-loop/simultaneous-presses.spec.ts` |
| TC-08 | Nobody presses | Nothing ends by itself in a host-driven game; once the time is up, one click on the host's "Next" shows the answer, and the feed says time's up | `core-loop/time-runs-out.spec.ts` |
| TC-09 | The host ends a question early, holding "Next", then gives it to a player | One click ends nothing and says "Hold it down"; held, the answer shows. "Give it to…" on the question's heading in the feed scores it for the chosen player; the turn to pick stays | `core-loop/host-gives-later.spec.ts` |
| TC-10 | The host doubles a right answer | "2×" makes the pad ±200 and scores +200; the next question starts at "1×" | `core.spec.ts` |
| TC-11 | A typed answer | Only the winner gets the field; the host sees the answer, the others see "sent"; the answer clock locks the field, not the question | `core-loop/typed-answer.spec.ts` |
| TC-12 | The last question of a round | Results and "Ready 0 of 2" on every screen and the host's panel, with no seat marked as picking (bug #4); the host may start before all are ready; round 2's board, scores kept, the lowest score picks first | `core-loop/round-ends-next-begins.spec.ts` |
| TC-13 | The phone layout, at every moment of a question | Seat cards and chat in the "Panel" drawer; the buzzer row, false start, answer field, verdict and answer are whole on the screen, and nothing scrolls sideways | `core-loop/phone-layout.spec.ts` |
| TC-14 | A watcher's screen | Follows every step with no buzzer, no controls and no host's answer card | `core.spec.ts` (in part) |
| TC-15 | The host takes every cell left off with "Edit the board" | The round ends at once, its results on every screen (bug #1) | `board-edit.spec.ts` |
| TC-16 | A whole game of the short pack | Two rounds with their results and standings, round 2's start with the lower score to pick, the final's strike, stakes and written answers, the host's verdicts, and "Game over" with the final standings, on every screen | `whole-game.spec.ts` |

## Joining and seats

| ID | Case | Expected | Test |
|---|---|---|---|
| TC-20 | The host makes a private game from a pack | The host lands in the room | `support/table.ts` (`createGame`), in every table test |
| TC-21 | Players and a watcher join by the room's link | Each takes their role and seat | `seed.spec.ts` |
| TC-22 | The host starts the game | The host chooses who picks first; the board comes up | `seed.spec.ts` |
| TC-23 | A new public game is made while the join screen is open | It shows up on the list by itself | `join.spec.ts` |
| TC-120 | «My games» with no game yet, then with a game taken off the menu | The button is grey, then opens a list with that game, and a tap goes back to the same seat | `join.spec.ts` |
| TC-122 | A page breaks while a player is in a game; they press «Reload the page» (`crash.reload`) | It says «Something went wrong» (`crash.title`) and what, never a blank page; the reload brings them back to their seat | `crash.spec.ts` |
| TC-123 | A page breaks every time it opens; «To the menu» (`crash.toMenu`) | The menu opens | `crash.spec.ts` |
| TC-124 | Another language is chosen in Settings | The words change at once, and the page opens in it again | `language.spec.ts` |
| TC-24 | The host adds a seat and takes one away mid-game | The row of seats gets the new seat, then loses one | `seats.spec.ts` |
| TC-25 | A player renames themselves mid-game | The host accepts the new name and every screen shows it | `names.spec.ts` |

## Question kinds and appeals

| ID | Case | Expected | Test |
|---|---|---|---|
| TC-30 | A number answer with a margin | The game judges it: outside the margin wrong, inside right; before the answer the table sees the wrong guess but not how far off it was | `numbers.spec.ts` |
| TC-100 | The host turns on «Number questions: higher or lower» (`newGame.numberHint`) mid-game; a wrong number guess | The table sees «answer is lower» (`board.number.lower`), still not how far off | `numbers.spec.ts` |
| TC-31 | A question for everyone | Every player writes; the host judges each silently and sums up at will | `everyone.spec.ts` |
| TC-32 | A player judged wrong appeals | The table votes the answer right and the score turns round | `appeal.spec.ts` |
| TC-33 | A question with lettered options | The answering player taps a letter; the game judges it | `kinds.spec.ts` |
| TC-121 | «Choice questions get cheaper» (`newGame.fallingPrice`) is on; a wrong letter, then a right one | The price on every screen goes from 100 to 75, the old one struck through; the first player loses 100, the second wins 75 | `kinds.spec.ts` |
| TC-34 | A no-risk question | Only the picker answers; right pays double, wrong costs nothing | `kinds.spec.ts` |
| TC-35 | A point on a picture | The player taps the spot; the game judges it by the margin; with the answer, the watcher and a phone open the picture full screen with that player's pin on it | `kinds.spec.ts` |
| TC-36 | A cat in the bag | The picker chooses from the players, each with their picture, name and score; the one chosen answers it alone | `kinds.spec.ts` |
| TC-37 | An auction | The line at the top of the stage names the bidder on every screen, and their seat is marked; the highest bid answers alone, for the bid; somebody who cannot outbid it passes by themselves | `kinds.spec.ts` |
| TC-115 | An auction picked by a player with fewer points than its price | The price is bid for them and the next player is asked at once; a wrong answer takes them below zero; nobody is offered "All in" below the price | `kinds.spec.ts` |
| TC-38 | Stakes for everyone | The question shows only once every player with points has staked | `kinds.spec.ts` |
| TC-39 | The host's pause | Every screen says the host paused; resume lifts it | `kinds.spec.ts` |

## Connections, loading and sound

| ID | Case | Expected | Test |
|---|---|---|---|
| TC-40 | A round starts | Every screen says in the chat's "Game" tab when it has loaded the round's media | `preload.spec.ts` |
| TC-41 | A screen joins mid-game | It gets the whole room once, then only small changes while a question plays | `updates.spec.ts` |
| TC-42 | A press on a slow connection | It shows at once on the phone, and the button comes back if no verdict comes | `core.spec.ts` |
| TC-43 | A phone back from the background, its connection dead | It is back in the game by itself; the game paused for it meanwhile | `core.spec.ts` |
| TC-44 | A player reloads their phone | Back in their seat, score and all | `core.spec.ts` |
| TC-45 | A screen whose sound the browser blocked | It says so, and one click turns sound on | `sound.spec.ts` |
| TC-98 | A phone presses the buzzer before the signal, then «Pass» | Both presses are in the room's log with the button's state, the player's own id, browser and name, and the phone's copy of the game matches the server's | `pressLog.spec.ts` |
| TC-99 | A phone shows another app during a question, past the grace: back before halfway, then away again past it | «Welcome back» (`board.buzz.back`) holds the button, then it opens; past halfway it says «Away - passed» (`board.buzz.away`) and stays so | `awayRule.spec.ts` |
| TC-125 | Every file of the round falls through once on a player's phone, as between two networks | Each is asked for again; the chat says the round is loaded, with none missing | `preload.spec.ts` |
| TC-126 | The right answer is a sentence and its content a clip; then a paragraph with no clip | On a big screen the words are beside the clip, on a phone above it, the clip with room of its own; the paragraph is on screen from its first word to its last | `longAnswer.spec.ts` |
| TC-128 | The right answer is a long list written with slashes and no spaces, with a clip | It stays inside the host's box beside the stage, and on the stage it breaks between the names instead of shrinking to the smallest type | `longAnswer.spec.ts` |

## Game modules

| ID | Case | Expected | Test |
|---|---|---|---|
| TC-50 | A module on the test bench | It paints the stage and the game's own controls run it | `moduleTest.spec.ts` |
| TC-51 | The host gives a verdict at half | The module gets it, and the host accepts the module's proposal | `moduleTest.spec.ts` |
| TC-52 | The module prompt's own example | It plays: the closest guess takes the price | `moduleTest.spec.ts` |
| TC-53 | A module whose code throws | The author is told which file and line | `moduleTest.spec.ts` |
| TC-54 | A hostile module tries to get out of its frame | Every way it tries fails | `moduleSecurity.spec.ts` |
| TC-55 | A module cell in a real game | Named on its card, its stage on every screen, the points the host accepts | `moduleGame.spec.ts` |
| TC-116 | A module opens while the host's machine is busy | It starts all the same, its stage on every screen | `moduleGame.spec.ts` |
| TC-102 | A player triple-clicks the question, then right-clicks it; on a phone, holds a finger on it | Nothing is selected, the chat's field still selects; «Copy» (`board.copy`) puts the question on the clipboard | `copyText.spec.ts` |
| TC-103 | The answer to a question whose pack has a note on it | The note is not on screen; the «i» in the answer's corner opens it, Escape closes it | `answerNote.spec.ts` |
| TC-101 | The host accepts a module's result, then changes one player's line in the chat: another number, wrong, right | Each player's points are a line of their own and only that score moves; the other player, with no line, can still be given points | `moduleGame.spec.ts` |
| TC-56 | A reload mid-module | It carries on where it was | `moduleState.spec.ts` |
| TC-57 | A game pause during a module | The module's own clock stands still on every screen, and runs on after | `moduleState.spec.ts` |
| TC-58 | A song added from a module cell's own form | It goes into the pack and fills the fields about it | `moduleCell.spec.ts` |
| TC-59 | The official template module in a real game | The picker answers, the host's verdict becomes the module's proposal, accepted it scores | `officialModules.spec.ts` (when the module repos are checked out beside this one) |
| TC-110 | The official "Guess the Song" with no song named | The demo tune plays; a buzz on the first clip wins the whole price | `officialModules.spec.ts` (as above) |
| TC-104 | A module offers «Pass the whole question» (`module.passAll`) | The buzzer sits on top, «Pass» and the whole pass under it; the whole pass is held for a second and takes that player out of the question, and their buzzer says «Passed» (`board.buzz.passed`) | `moduleTest.spec.ts` |
| TC-105 | In the official "Guess the Song", on a phone, a player passes on the whole song, then the other | The stage lists who passed the song, and their buzzer says «Passed» (`board.buzz.passed`), after a reload too; with nobody left, nobody got it and nobody loses points | `officialModules.spec.ts` (as above) |
| TC-106 | Players talk in the chat, on a computer and a phone | Each player's name has its own colour, the same after a reload; "Chat" holds only what people say, "Game" only what happened, with no typing field; a message meanwhile is counted on "Chat"; the tab chosen survives a reload | `chat.spec.ts` |
| TC-107 | More messages than fit | The chat stays at the newest one, unless its reader has scrolled up | `chat.spec.ts` |
| TC-108 | The host changes an answer's line: wrong, a pass, another number, and right again | The score follows each time and ends where it was | `scoreLines.spec.ts` |
| TC-109 | The host gives points from an earlier question's heading | In "Scores" the new line stands under that heading, before what came since | `scoreLines.spec.ts` |
| TC-111 | The official "The Smartest" | Its stage opens on every screen, the show's name on it | `officialModules.spec.ts` (as above) |
| TC-112 | The host lets go of a player's "Skip" too soon, then holds it, while everyone stakes | Too soon, it only says "Hold it down"; held, that player stakes 1, still writes their answer, and wins 1 point for it; a player with no points is not asked, stakes nothing, and still answers | `kinds.spec.ts` |
| TC-113 | A finished question is opened from the chat, by a watcher and on a phone | The question, its answer and who scored, on that screen alone; no way to open it while it is played; the next question closes it, and the phone is back at its buzzer | `finishedQuestion.spec.ts` |
| TC-114 | The host types a score over, then a reason | The reason is on the line in the chat, and behind its "i" | `finishedQuestion.spec.ts` |
| TC-97 | Sound turned on in a module's clip, outside a game (the pack editor's preview, the test bench) | It stays on for the next clip | `moduleTest.spec.ts` |

## The pack editor

All in `editor.spec.ts`, one test each, except TC-89. TC-71 and TC-72 skip themselves on a
machine without `ffmpeg`. The editor is for Chrome on a computer.

| ID | Case | Expected |
|---|---|---|
| TC-60 | A pack is opened, renamed, undone and redone, and saved | The saved file has the change |
| TC-61 | The page is gone with unsaved changes | They come back when the editor opens again |
| TC-62 | A changed pack is closed | A dialog asks, with its three buttons on one line inside it |
| TC-63 | A new pack is built and saved | The game reads it |
| TC-64 | In tiles, the first of the two views: «+», the panel, new rounds and themes | A question is added, edited and deleted; rounds and themes are added |
| TC-65 | The prices form | It starts from the round: 200 by 200 in the second |
| TC-66 | A theme's own question | It asks a question that has only a picture |
| TC-67 | A question with a picture and options A to D | The game finds every file |
| TC-68 | A picture in the short card | It keeps its shape and opens full screen |
| TC-69 | A linked picture in the short card | It shows, marked as a link |
| TC-70 | The pack's files list | It scrolls, keeps its rows whole and stays on screen |
| TC-71 | A pack with a link and a WAV is normalized | The game finds every file |
| TC-72 | A photo saved as a big PNG is normalized | It becomes a JPEG under the limit |
| TC-73 | A question with a picture is copied into another pack | The picture comes too |
| TC-74 | In the tree, a question dragged onto another pack's tab | It moves there |
| TC-75 | In tiles, a question dragged onto another pack's tab | It lands where it is dropped |
| TC-76 | A pack's tab dragged along the row | It moves to the new place |
| TC-77 | In tiles, a question dropped on another theme | It moves to the theme's end, one undo away |
| TC-78 | In the tree, a question dropped on another theme | It moves there |
| TC-117 | In the tree, the pointer moves to a row while another one is selected | Only the row under the pointer is lit and shows its buttons |
| TC-119 | In the tree, a theme is opened by its name | Its arrow points down, its card stands clear of the row; the arrow closes it all |
| TC-127 | A question answered by a spot, its picture 800 by 500 | At a glance the answer is the picture, which opens full screen; in the large window a click sets the spot, a tolerance typed too big becomes 0.312, the slider sets the smallest; the saved file has both |
| TC-79 | In tiles, a round is folded | It stays folded across tabs; the selection's round is marked |
| TC-80 | A question's tile in the tiles view | It opens the question |
| TC-81 | A question is opened | It opens at a glance; an empty one opens in full |
| TC-82 | The side panel | It lists the pack's pictures and how often each is used |
| TC-83 | A warning is clicked | It jumps to its question |
| TC-84 | The typography fix | Dots become an ellipsis and quotes «», one undo away |
| TC-85 | The preview of a plain question, as the host and as a player | Each «Next» shows one thing: the price, the steps, the timer, the answer with how the players did; the host sees the answer beside the stage from the start, a player does not; «Start over» (`editor.preview.restart`) begins again |
| TC-118 | The preview of a cat and of an auction | Each of their screens comes once; a price the host names on the stage is the question's price |
| TC-86 | A question above picture options in the preview | It is never cut off |
| TC-87 | A theme marked to be played in order | The game opens one question at a time |
| TC-88 | The menu on a phone | It has no editor |
| TC-89 | The media editor, with no pack open | It cuts a song into two parts, each saved to the disk (`mediaEditor.spec.ts`) |

## Phones

What a phone brings that a desk does not, in the browser rather than by hand.

| ID | Case | Expected | Test |
|---|---|---|---|
| TC-90 | The phone's connection drops mid-question and comes back | With no reload, its "Pass" reaches the server: the host sees it passed | `phone.spec.ts` |
| TC-91 | The phone's clock is five minutes slow | Its press is timed by the server clock it measured: a press 1.5 s in reads about 1.5 s, not 0.0 | `phone.spec.ts` |
| TC-92 | A finger touches the buzzer and stays down | The buzz is in before the finger lifts; the buzzer does not zoom on a double tap | `phone.spec.ts` |
| TC-93 | A phone joins on a slow mobile network, nothing in its cache | It still loads the round's media, and the chat's "Game" tab says so | `phone.spec.ts` |
| TC-94 | A video question on a phone | The video plays inline, never full screen | `phone.spec.ts` |
| TC-95 | A sound question on a phone | The sound plays, unmuted, once the player has tapped | `phone.spec.ts` |
| TC-96 | The room's QR code | It holds the room's link; the join screen's camera reads it and opens the room | `phone.spec.ts` |

## Not covered yet

No case covers these in browsers yet; the server's unit and live tests cover most of them:
a final of more than two themes, the host's tools other than "Edit the board" and the
round jump, the host-less game, joining by PIN, and the Ukrainian and Russian texts.
