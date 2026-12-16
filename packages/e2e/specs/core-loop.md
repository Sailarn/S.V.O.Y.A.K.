# S.V.O.Y.A.K. - Core game loop test plan

## Application Overview

### Application under test

S.V.O.Y.A.K. is a team quiz in the SIGame / Jeopardy format. A host reads the questions, players race to buzz in, and scores move over several rounds. It is a web app: one server holds every room, and browsers join by link or PIN with no account. The host drives the game one step at a time with a single **Next** button. In a host-driven game only the cards of the opening and round shows move on by themselves.

### Scope

One question from the board to the scores, and the end of a round:

- The main path: the picker picks a cell, the theme and price are announced, the question is shown, the buzzers open, a player buzzes, the host judges, the score moves on every screen, and the turn to pick passes to whoever answered right.
- Wrong answers: points taken off, the other player let in, nobody winning when everyone is wrong.
- Edge cases: a press before the buzzers open (false start), two presses at almost the same moment, nobody pressing before the time runs out, the host ending a question early, the host doubling a right answer with one tap, a typed answer.
- The end of a round: the last cell closes the board, the round's results come up, and the next round begins.
- Layouts: the key moments on PhonePlayer's phone layout and on DesktopWatcher's screen.

### Out of scope

Special question kinds (cat in the bag, auction, no risk, for everyone, stakes for everyone, lettered options, number and picture-point answers), media playback, the final round, the end of the game, appeals, pauses and reconnects, the chat, the host's tools other than **Edit the board**, the automatic (host-less) game mode, and the Ukrainian and Russian translations.

### Environment

- Seed: `packages/e2e/tests/seed.spec.ts`. It opens four browser contexts and leaves the game on the board of round 1 ("Round 1 of 3" in the header) with every score at 0 and DesktopPlayer chosen to pick first.
- The four roles:
  - **DesktopHost** - desktop, 1440 x 900. Runs the game. This is the page the test drives directly.
  - **DesktopPlayer** - desktop, 1440 x 900. A player.
  - **PhonePlayer** - phone layout, 390 x 844, touch. A player. On the phone the seat cards, the "I'm ready" button and the chat sit in a drawer opened with the **Panel** button at the bottom and closed with **Collapse the panel**.
  - **DesktopWatcher** - desktop, 1440 x 900. Watches; has no buzzer and no controls.
- Acting as anyone other than DesktopHost: through `browser_run_code`, `page.context().browser().contexts()` lists the contexts in the seed's order (DesktopPlayer, PhonePlayer, DesktopWatcher, DesktopHost), and each context's `pages()[0]` is that person's page.
- Room rules are the defaults of a new game: 25 seconds for the table to buzz in, 25 seconds for the winner to answer, false starts on with a 3-second lock, a wrong answer costs the price, the first press wins, a right answer takes the turn to pick. The app runs in English.
- The picker has 60 seconds to choose a cell; after that the server picks one at random and says so in the feed ("DesktopPlayer: time's up - a random question, ..."). Start each case within that time.
- The host sees the right answer of the open question in a card labelled "Answer" in their panel from the moment the cell is picked. Nobody else does.

### Test data

The repo's test pack, `fixtures/test-pack/content.xml` ("S.V.O.Y.A.K - test pack"):

- Round 1 "Basics": themes **Content** (100 to 600), **Answers** (100 to 600) and **Numbers** (100). 13 cells.
- Round 2 "Specials": themes **Cats** (100 to 600), **Stakes** (100 to 500) and **Delivery** (100 to 500).
- Round 3 "Final".
- The cell used throughout is **Content 100**: a plain text question, "Text only. What is 2 + 2?", right answer "4". The theme's note is "Text, picture, sound, video and steps."

### Conventions

- Button names are the visible English labels. Four labels in the app contain a long dash; this plan writes it as a plain hyphen: "Wrong - show the answer", "Say you are ready - the host starts the next round.", "Not the signal yet - pressing now is a false start", "nobody scored - skipped". Test code should take every label from `en.json`, never from this document.
- The judging pad's buttons carry their points in their names: "Right +100", "Pass 0", "Wrong -100" (the app draws the minus as a true minus sign). The multiplier buttons read "0.5×", "1×" and "2×".
- "Every screen" means DesktopHost, DesktopPlayer, PhonePlayer and DesktopWatcher.
- A seat card is the player's card in the row of seats: name, score, and marks such as "Choosing the next question" or "Ready to play". During a question it also shows how many seconds after the buttons opened the player pressed (for example "1.14 s") and, once judged, the verdict ("+100", "-100").

### Verification status

Every case was run live on 2026-12-12 against the e2e test server and client, in four fresh seeded games, acting as all four people through `browser_run_code`. Expected results are what the app showed. Where a case was seen on a different cell of the same kind (a plain question) than the one the steps name, the case says so. No case rests on the code alone.

## Test Scenarios

### 1. Main path

**Seed:** `packages/e2e/tests/seed.spec.ts`

#### 1.1. TC-01 A right answer scores on every screen and takes the turn to pick

**Priority:** High | **Type:** Positive | **Roles:** DesktopHost, DesktopPlayer, PhonePlayer, DesktopWatcher

**Preconditions:** The seed has run. Round 1 is on the board, every score is 0, DesktopPlayer is choosing the next question.

**File:** `packages/e2e/tests/core.spec.ts` ("a question is picked, buzzed, judged and scored on every screen")

**Steps:**
  1. Every screen: look at the board before anyone acts.
    - expect: The header reads "Round 1 of 3" and the board shows Content (100 to 600), Answers (100 to 600) and Numbers (100).
    - expect: DesktopPlayer's seat card carries the mark "Choosing the next question"; PhonePlayer's does not.
    - expect: Both players' seat cards show 0. On PhonePlayer's phone the seat cards are inside the "Panel" drawer.
  2. DesktopPlayer clicks the cell Content 100.
    - expect: Every screen shows the announcement: the theme "Content", its note "Text, picture, sound, video and steps." and the price 100.
    - expect: DesktopHost's panel shows "Next" and the card "Answer" with "4".
    - expect: No player has a buzzer yet.
  3. DesktopHost clicks "Next".
    - expect: Every screen shows "Content", "100" and the question "Text only. What is 2 + 2?".
    - expect: DesktopPlayer and PhonePlayer each see "Pass" and a yellow "Buzz in!" button under the question (not yet the signal: see TC-06).
    - expect: DesktopWatcher sees the question and no buzzer row.
    - expect: DesktopHost's panel shows "Next" (it opens the buzzers).
  4. DesktopHost clicks "Next" to open the buzzers.
    - expect: A yellow frame appears round the stage on every screen; its top edge shrinks as the table's 25 seconds run.
    - expect: Both players' "Buzz in!" buttons are enabled.
    - expect: DesktopHost's panel still has "Next", which now ends the question if nobody answers.
  5. PhonePlayer presses "Buzz in!".
    - expect: PhonePlayer's buttons turn to "Buzzed" at once ("Pass" disabled), then to "Answering…"; a text field "Answer" (placeholder "Your answer") and a disabled "Send" appear above them.
    - expect: DesktopPlayer's button reads "Too slow" and is disabled.
    - expect: PhonePlayer's seat card shows the press time, for example "1.14 s", on every screen that shows seat cards.
    - expect: DesktopHost's panel shows the judging pad: "PhonePlayer", "answering aloud", the multiplier group "0.5×" / "1×" (pressed) / "2×", the buttons "Right +100", "Pass 0", "Wrong -100", the button "Wrong - show the answer", and "Next".
  6. DesktopHost clicks "Right +100".
    - expect: Every screen replaces the question with the answer "4" and a "Show the question" button.
    - expect: PhonePlayer sees "Correct!" above the answer; DesktopPlayer and DesktopWatcher see the label "Answer" instead.
    - expect: PhonePlayer's seat card shows 100 and the verdict "+100"; DesktopPlayer's still shows 0.
    - expect: The mark "Choosing the next question" has already moved to PhonePlayer's seat card.
    - expect: The buzzer row is gone; DesktopHost's panel shows "Next".
  7. DesktopHost clicks "Next".
    - expect: The board is back on every screen without Content 100.
    - expect: PhonePlayer carries "Choosing the next question"; DesktopPlayer does not.
  8. PhonePlayer taps the cell Content 200.
    - expect: The announcement of "Content" for 200 comes up on every screen: the turn to pick has passed to PhonePlayer.

#### 1.2. TC-02 Only the picker or the host can open a cell

**Priority:** Medium | **Type:** Negative | **Roles:** PhonePlayer, DesktopWatcher, DesktopHost

**Preconditions:** The seed has run. DesktopPlayer is choosing the next question.

**File:** `packages/e2e/tests/core-loop/only-picker-picks.spec.ts`

**Steps:**
  1. PhonePlayer taps the cell Content 100.
    - expect: Nothing opens: the board stays on every screen with Content 100 on it.
  2. DesktopWatcher clicks the cell Content 100.
    - expect: Nothing opens; the board is unchanged on every screen.
  3. DesktopHost clicks the cell Content 100 on DesktopPlayer's behalf.
    - expect: The announcement of "Content" for 100 comes up on every screen: the host may pick for the picker.
    - expect: DesktopPlayer keeps the mark "Choosing the next question".

### 2. Wrong answers

**Seed:** `packages/e2e/tests/seed.spec.ts`

#### 2.1. TC-03 A wrong answer costs points and lets the other player in

**Priority:** High | **Type:** Negative | **Roles:** DesktopHost, DesktopPlayer, PhonePlayer, DesktopWatcher

**Preconditions:** The seed has run. DesktopPlayer is choosing the next question.

**File:** `packages/e2e/tests/core-loop/wrong-answer-lets-other-in.spec.ts`

**Steps:**
  1. DesktopPlayer clicks Content 100; DesktopHost clicks "Next" twice (show the question, open the buzzers).
    - expect: Both players' "Buzz in!" buttons are enabled.
  2. PhonePlayer presses "Buzz in!".
    - expect: DesktopHost's judging pad names PhonePlayer.
  3. DesktopHost clicks "Wrong -100".
    - expect: PhonePlayer's seat card shows -100 and the verdict "-100" on every screen.
    - expect: PhonePlayer's buttons read "Pass" (disabled) and "Wrong answer" (disabled) for the rest of the question.
    - expect: The question stays on screen; the answer is not shown.
    - expect: DesktopHost's panel shows "Next" (it reopens the buzzers for whoever is left). Until then DesktopPlayer's button reads "Buzz in!" but is not the signal (see Open questions, item 2).
  4. DesktopHost clicks "Next".
    - expect: DesktopPlayer's "Buzz in!" is enabled; PhonePlayer's still reads "Wrong answer".
  5. DesktopPlayer presses "Buzz in!".
    - expect: DesktopHost's judging pad names DesktopPlayer, with "1×" pressed again.
    - expect: DesktopPlayer's seat card shows a press time counted from the reopening (under a second in the live run).
  6. DesktopHost clicks "Right +100".
    - expect: The answer "4" is shown on every screen, with "Correct!" on DesktopPlayer's screen.
    - expect: Scores on every screen: DesktopPlayer 100, PhonePlayer -100.
  7. DesktopHost clicks "Next".
    - expect: Content 100 is gone from the board; DesktopPlayer carries "Choosing the next question".

#### 2.2. TC-04 Both players wrong: nobody wins the question

**Priority:** High | **Type:** Negative | **Roles:** DesktopHost, DesktopPlayer, PhonePlayer, DesktopWatcher

**Preconditions:** The seed has run. DesktopPlayer is choosing the next question.

**File:** `packages/e2e/tests/core-loop/both-wrong-nobody-wins.spec.ts`

**Steps:**
  1. DesktopPlayer clicks Content 100; DesktopHost clicks "Next" twice.
    - expect: Both players' "Buzz in!" buttons are enabled.
  2. PhonePlayer presses "Buzz in!"; DesktopHost clicks "Wrong -100".
    - expect: PhonePlayer shows -100 on every screen and the question stays open.
  3. DesktopHost clicks "Next"; DesktopPlayer presses "Buzz in!"; DesktopHost clicks "Wrong -100".
    - expect: With every seated player out, the question closes by itself: the answer "4" is shown on every screen under the label "Answer", and nobody sees "Correct!".
    - expect: DesktopPlayer and PhonePlayer each get an "Appeal" button under the answer.
    - expect: Scores on every screen: DesktopPlayer -100, PhonePlayer -100.
    - expect: DesktopHost's panel shows only "Next": no judging pad.
  4. DesktopHost opens "Chat and events".
    - expect: The feed has "PhonePlayer −100", "DesktopPlayer −100" and the line "«Content» for 100: nobody got it right" with a "Give it to…" button.
  5. DesktopHost clicks "Next".
    - expect: Content 100 is gone from the board.
    - expect: The turn to pick has not moved: DesktopPlayer still carries "Choosing the next question".

#### 2.3. TC-05 "Wrong - show the answer" ends the question without letting anyone else in

**Priority:** Medium | **Type:** Negative | **Roles:** DesktopHost, PhonePlayer, DesktopPlayer, DesktopWatcher

**Preconditions:** The seed has run. DesktopPlayer is choosing the next question. (Run live on Content 200 at 1×: the steps below use Content 100.)

**File:** `packages/e2e/tests/core.spec.ts` ("a wrong answer that gives the other away ends the question, nobody else let in")

**Steps:**
  1. DesktopPlayer clicks Content 100; DesktopHost clicks "Next" twice; PhonePlayer presses "Buzz in!".
    - expect: DesktopHost's judging pad names PhonePlayer.
  2. DesktopHost clicks "Wrong - show the answer".
    - expect: PhonePlayer's score drops by 100 on every screen, with the verdict "-100" on the seat card.
    - expect: The answer "4" is shown at once on every screen.
    - expect: DesktopPlayer has no buzzer: nobody else is let in, and DesktopPlayer's score does not change.
    - expect: DesktopHost's panel shows only "Next"; the feed gets "«Content» for 100: nobody got it right".
  3. DesktopHost clicks "Next".
    - expect: Content 100 is gone from the board on every screen; DesktopPlayer still picks.

### 3. Edge cases

**Seed:** `packages/e2e/tests/seed.spec.ts`

#### 3.1. TC-06 A press before the buzzers open is a false start that locks the button for 3 seconds

**Priority:** High | **Type:** Edge | **Roles:** PhonePlayer, DesktopPlayer, DesktopHost

**Preconditions:** The seed has run (false starts on, 3-second lock). DesktopPlayer is choosing the next question.

**File:** `packages/e2e/tests/core-loop/false-start.spec.ts`

**Steps:**
  1. DesktopPlayer clicks Content 100; DesktopHost clicks "Next" once, so the question is shown but the buzzers are not open.
    - expect: Both players' buzzers read "Buzz in!" and are pressable, but their accessible name is "Not the signal yet - pressing now is a false start".
  2. PhonePlayer presses the buzzer.
    - expect: PhonePlayer's button reads "False start" and is disabled.
    - expect: DesktopPlayer's button is unchanged.
    - expect: DesktopHost sees no judging pad.
  3. Within the 3 seconds, DesktopHost clicks "Next" to open the buzzers, and PhonePlayer presses again.
    - expect: PhonePlayer's press is ignored: the button still reads "False start" and DesktopHost still sees no judging pad.
    - expect: DesktopPlayer's "Buzz in!" is enabled (accessible name now "Buzz in!").
  4. Wait until the 3-second lock has run out.
    - expect: PhonePlayer's button reads "Buzz in!" again and is enabled: a false start holds the player for a moment, it does not shut them out of the question.
  5. PhonePlayer presses "Buzz in!".
    - expect: DesktopHost's judging pad names PhonePlayer; DesktopPlayer's button reads "Too slow".
    - expect: No score has changed: a false start costs no points.

#### 3.2. TC-07 Two presses at almost the same moment give exactly one winner

**Priority:** High | **Type:** Edge | **Roles:** DesktopPlayer, PhonePlayer, DesktopHost, DesktopWatcher

**Preconditions:** The seed has run. DesktopPlayer is choosing the next question.

**File:** `packages/e2e/tests/core-loop/simultaneous-presses.spec.ts`

**Steps:**
  1. DesktopPlayer clicks Content 100; DesktopHost clicks "Next" twice.
    - expect: Both players' "Buzz in!" buttons are enabled.
  2. In one browser_run_code call, press both players' "Buzz in!" buttons together with Promise.all.
    - expect: DesktopHost's judging pad names exactly one player.
    - expect: The winner's button reads "Answering…"; the other's reads "Too slow" and is disabled.
    - expect: Both seat cards show a press time, and the same winner is shown on every screen. Live runs: 3.19 s against 3.21 s (the earlier press, PhonePlayer, won); 1.53 s against 1.53 s (DesktopPlayer won).
  3. DesktopHost clicks "Wrong -100", then "Next".
    - expect: The winner shows -100 and reads "Wrong answer".
    - expect: The player who lost the race is not shut out: their "Buzz in!" is enabled again.
  4. The other player presses "Buzz in!"; DesktopHost clicks "Right +100".
    - expect: The other player shows 100 on every screen and sees "Correct!".
  5. Repeat steps 1 and 2 from a fresh seed several times.
    - expect: Every run has exactly one winner, the same on all four screens. Which player wins may vary from run to run.

#### 3.3. TC-08 Nobody presses before the table's time runs out

**Priority:** Medium | **Type:** Edge | **Roles:** DesktopHost, DesktopPlayer, PhonePlayer, DesktopWatcher

**Preconditions:** The seed has run (25 seconds to buzz in). DesktopPlayer is choosing the next question. (Run live on Content 200 and Content 300, both plain questions.)

**File:** `packages/e2e/tests/core-loop/time-runs-out.spec.ts`

**Steps:**
  1. DesktopPlayer clicks Content 100; DesktopHost clicks "Next" twice.
    - expect: The yellow frame appears round the stage and both players' "Buzz in!" buttons are enabled.
  2. Nobody presses. Wait 27 seconds.
    - expect: Nothing ends by itself in a host-driven game: the question stays up, both "Buzz in!" buttons are still enabled (see Open questions, item 1), and DesktopHost still has "Next".
    - expect: Nobody's score changes.
  3. DesktopHost clicks "Next".
    - expect: The answer "4" is shown on every screen under the label "Answer".
    - expect: Scores stay at 0 for both players.
  4. DesktopHost opens "Chat and events".
    - expect: The feed has the line "«Content» for 100: time's up, nobody scored" with a "Give it to…" button.
  5. DesktopHost clicks "Next".
    - expect: Content 100 is gone from the board; DesktopPlayer still carries "Choosing the next question".

#### 3.4. TC-09 The host ends a question before anyone presses, then gives it to a player

**Priority:** Low | **Type:** Edge | **Roles:** DesktopHost, DesktopPlayer, PhonePlayer, DesktopWatcher

**Preconditions:** The seed has run. DesktopPlayer is choosing the next question. (Run live on Answers 300, a plain question worth 300.)

**File:** `packages/e2e/tests/core.spec.ts` ("a question skipped by mistake is given to a player from its line in the chat"), in part

**Steps:**
  1. DesktopPlayer clicks Content 100; DesktopHost clicks "Next" twice.
    - expect: Both players' "Buzz in!" buttons are enabled.
  2. Well inside the 25 seconds, DesktopHost clicks "Next".
    - expect: The answer "4" is shown on every screen; no score changes.
  3. DesktopHost opens "Chat and events".
    - expect: The feed has the line "«Content» for 100: nobody scored - skipped" with a "Give it to…" button.
  4. DesktopHost clicks "Give it to…".
    - expect: A dialog opens with "Content · 100", a group "To" with the buttons "DesktopPlayer" and "PhonePlayer", a group "Change the verdict" with "Right" (pressed) and "Wrong", the multiplier group, "+100", and a "Give" button that is disabled until a player is chosen.
  5. DesktopHost clicks "PhonePlayer" in the dialog, then "Give".
    - expect: PhonePlayer's score rises by 100 on every screen.
    - expect: After DesktopHost clicks "Next", the turn to pick has not moved: DesktopPlayer still carries "Choosing the next question".

#### 3.5. TC-10 The host doubles a right answer with one tap

**Priority:** Medium | **Type:** Edge | **Roles:** DesktopHost, PhonePlayer, DesktopPlayer, DesktopWatcher

**Preconditions:** The seed has run. DesktopPlayer is choosing the next question. (Run live on Content 300: "Right +300" became "Right +600"; the steps below use Content 100.)

**File:** `packages/e2e/tests/core.spec.ts` ("the host doubles a right answer with one tap")

**Steps:**
  1. DesktopPlayer clicks Content 100; DesktopHost clicks "Next" twice; PhonePlayer presses "Buzz in!".
    - expect: DesktopHost's judging pad shows "1×" pressed, "Right +100" and "Wrong -100".
  2. DesktopHost clicks "2×".
    - expect: "2×" is pressed.
    - expect: The buttons now read "Right +200" and "Wrong -200".
  3. DesktopHost clicks "Right +200".
    - expect: PhonePlayer shows 200 and the verdict "+200" on every screen, and sees "Correct!".
  4. DesktopHost clicks "Next"; PhonePlayer (now the picker) taps Content 200; DesktopHost clicks "Next" twice; DesktopPlayer presses "Buzz in!".
    - expect: The judging pad starts again at "1×" with "Right +200" and "Wrong -200" for this 200 cell: the multiplier does not carry over.

#### 3.6. TC-11 The player who buzzed in types the answer and the host sees it

**Priority:** Medium | **Type:** Positive | **Roles:** PhonePlayer, DesktopHost, DesktopPlayer, DesktopWatcher

**Preconditions:** The seed has run. DesktopPlayer is choosing the next question.

**File:** `packages/e2e/tests/core-loop/typed-answer.spec.ts`

**Steps:**
  1. DesktopPlayer clicks Content 100; DesktopHost clicks "Next" twice; PhonePlayer presses "Buzz in!".
    - expect: PhonePlayer gets a text field "Answer" with the placeholder "Your answer" and a "Send" button, disabled while the field is empty.
    - expect: DesktopPlayer, who did not win the race, gets no answer field.
  2. PhonePlayer types "5" and clicks "Send".
    - expect: PhonePlayer sees "Sent: «5»" under the field.
    - expect: DesktopHost sees «5» under PhonePlayer's name in the judging pad (instead of "answering aloud") and on PhonePlayer's seat card.
    - expect: DesktopPlayer and DesktopWatcher see only the word "sent" on PhonePlayer's seat card, not the answer.
  3. Wait until the 25-second answer clock runs out.
    - expect: PhonePlayer's field is disabled with the placeholder "Time is up" and "Send" is disabled.
    - expect: The question does not end by itself: DesktopHost's judging pad is still there.
  4. DesktopHost clicks "Wrong -100".
    - expect: PhonePlayer shows -100, and «5» is now shown on PhonePlayer's seat card on every screen.

### 4. End of the round

**Seed:** `packages/e2e/tests/seed.spec.ts`

#### 4.1. TC-12 The last question closes the board and the next round begins

**Priority:** High | **Type:** Positive | **Roles:** DesktopHost, DesktopPlayer, PhonePlayer, DesktopWatcher

**Preconditions:** The seed has run. DesktopPlayer is choosing the next question. Round 1 has 13 cells; to keep the case short the host takes 12 of them off the board first.

**File:** `packages/e2e/tests/core-loop/round-ends-next-begins.spec.ts`

**Steps:**
  1. DesktopHost clicks "Tools" and then "Edit the board".
    - expect: DesktopHost sees "Editing the board: tap a cell to put it back or take it off" and a "Done" button, over the full board.
  2. DesktopHost clicks every cell of round 1 except Content 100 (Content 200 to 600, Answers 100 to 600, Numbers 100), then clicks "Done".
    - expect: Every screen shows the board with only Content 100 left; the rows Answers and Numbers stay, empty.
    - expect: No score has moved: both players show 0.
  3. DesktopPlayer clicks Content 100; DesktopHost clicks "Next" twice; PhonePlayer presses "Buzz in!"; DesktopHost clicks "Right +100".
    - expect: PhonePlayer shows 100 on every screen.
  4. DesktopHost clicks "Next".
    - expect: Instead of the board, every screen shows "Round 1 is over", "Basics", "Standings after the round" (PhonePlayer first with 100, DesktopPlayer second with 0), a "Score by round" table with the column "R1", "Ready 0 of 2" and "Say you are ready - the host starts the next round."
    - expect: DesktopPlayer has an "I'm ready" button in the side panel; PhonePlayer has it inside the "Panel" drawer.
    - expect: DesktopHost has a "Next round" button with a ready count under it (see Open questions, item 3).
  5. DesktopPlayer clicks "I'm ready".
    - expect: DesktopPlayer's button changes to "Not ready yet".
    - expect: The stage reads "Ready 1 of 2" on every screen and DesktopPlayer's seat card carries "Ready to play".
  6. DesktopHost clicks "Next round" without waiting for PhonePlayer.
    - expect: The host may start the round with not everyone ready.
    - expect: Every screen shows "Round 2" with "Specials" and "Cats in the bag, stakes and questions for everyone.", then each theme with its note: "Cats", "Stakes", "Delivery".
    - expect: While these cards are up, DesktopHost's panel shows "Moves on in N s" over a "Next" button that skips ahead.
  7. Wait for the themes to pass (about 5 seconds), or DesktopHost clicks "Next" through them.
    - expect: The header reads "Round 2 of 3" and every screen shows the board Cats (100 to 600), Stakes (100 to 500), Delivery (100 to 500).
    - expect: Scores carry over: PhonePlayer 100, DesktopPlayer 0; "Ready to play" is gone.
    - expect: The first pick of the new round goes to the lowest score: DesktopPlayer carries "Choosing the next question", not PhonePlayer, even though PhonePlayer answered the last question right.

### 5. Layouts

**Seed:** `packages/e2e/tests/seed.spec.ts`

#### 5.1. TC-13 PhonePlayer's phone layout at each key moment

**Priority:** Medium | **Type:** Positive | **Roles:** PhonePlayer (looked at), DesktopPlayer, DesktopHost

**Preconditions:** The seed has run. PhonePlayer's page is a 390 x 844 touch viewport. DesktopPlayer is choosing the next question.

**File:** `packages/e2e/tests/core.spec.ts` ("a buzz shows at once on the phone, and gives the button back if no verdict comes"), in part

**Steps:**
  1. Look at PhonePlayer's screen on the board.
    - expect: The header shows the logo, "Round 1 of 3", "Full screen", "Settings", "Profile · PhonePlayer" and "Leave the game".
    - expect: The board shows Content, Answers and Numbers with their prices; a "Panel" button sits at the bottom. No seat cards are on screen.
  2. PhonePlayer taps "Panel".
    - expect: The drawer opens with "Collapse the panel", both seat cards (DesktopPlayer 0 with "Choosing the next question", PhonePlayer 0, Seat 3, Seat 4) and "Chat and events".
  3. PhonePlayer taps "Collapse the panel"; DesktopPlayer clicks Content 100.
    - expect: PhonePlayer sees the announcement: "Content", the theme's note and 100.
  4. DesktopHost clicks "Next".
    - expect: PhonePlayer sees "Content", "100" and "Text only. What is 2 + 2?" with a row under it: "Pass" on the left and "Buzz in!" taking the rest.
  5. PhonePlayer taps the buzzer before the host opens the buzzers.
    - expect: The phone's button reads "False start" and is disabled, then reads "Buzz in!" again after about 3 seconds.
  6. DesktopHost clicks "Next"; PhonePlayer taps "Buzz in!".
    - expect: The stage gets the yellow frame; the row turns to "Pass" (disabled) and "Answering…", with the "Your answer" field and "Send" above it.
  7. DesktopHost clicks "Right +100".
    - expect: PhonePlayer sees "Correct!", the answer "4" and "Show the question"; the buzzer row is gone.
  8. DesktopHost clicks "Next"; PhonePlayer opens "Panel".
    - expect: PhonePlayer's seat card in the drawer shows 100 and carries "Choosing the next question".
  9. PhonePlayer taps "Collapse the panel", then taps Content 200.
    - expect: The announcement of Content for 200 opens on every screen.

#### 5.2. TC-14 DesktopWatcher's screen follows the game without any controls

**Priority:** Medium | **Type:** Positive | **Roles:** DesktopWatcher (looked at), DesktopPlayer, PhonePlayer, DesktopHost

**Preconditions:** The seed has run. DesktopPlayer is choosing the next question.

**File:** `packages/e2e/tests/core.spec.ts` (TC-01's test checks DesktopWatcher's screen), in part

**Steps:**
  1. Look at DesktopWatcher's screen on the board.
    - expect: The board and both seat cards with 0 are shown; DesktopPlayer carries "Choosing the next question".
    - expect: The side panel has only "Collapse the panel" and "Chat and events": no "Next", "Tools", "Pause", "Pass" or "Buzz in!", and no "Remove ... from the game" buttons on the seat cards.
  2. DesktopPlayer clicks Content 100; DesktopHost clicks "Next".
    - expect: DesktopWatcher sees the announcement of Content 100, then "Text only. What is 2 + 2?", and no buzzer row. The "Answer" card the host has is not shown.
  3. DesktopHost clicks "Next"; PhonePlayer presses "Buzz in!".
    - expect: DesktopWatcher sees PhonePlayer's press time on the seat card and no judging pad.
  4. DesktopHost clicks "Wrong -100".
    - expect: PhonePlayer's seat card shows -100 and "-100" on DesktopWatcher's screen and the question stays up.
  5. DesktopHost clicks "Next"; DesktopPlayer presses "Buzz in!"; DesktopHost clicks "Right +100".
    - expect: DesktopWatcher sees the answer "4" under the label "Answer" (never "Correct!", which only the player who answered right sees), and "Show the question".
    - expect: Scores on DesktopWatcher's screen: DesktopPlayer 100, PhonePlayer -100.
  6. DesktopHost clicks "Next".
    - expect: Content 100 is gone from DesktopWatcher's board and DesktopPlayer carries "Choosing the next question".

### 6. Open questions / suspected bugs

Each item was checked live on 2026-12-12 and is marked Reproduced, Not reproduced or Could not test live.

1. **A buzz after the table's time has run out still wins and scores in full - Reproduced; intended.** The owner confirmed it on 2026-12-16: in a host-driven game the host, not the clock, ends the question. Steps: DesktopPlayer picks Content 300; DesktopHost clicks "Next" twice; nobody presses for 27 seconds; DesktopPlayer presses "Buzz in!"; DesktopHost clicks "Right +300". Seen: after 27 seconds both players' "Buzz in!" buttons were still enabled and the stage gave no sign that time was up; the press was accepted (seat card "38.20 s"), the judging pad offered "Right +300", and DesktopPlayer scored +300. In a host-driven game nothing closes the buzzers when the 25 seconds end.
2. **After a wrong answer, a press before the host reopens the buzzers is a false start - Reproduced; intended.** The owner confirmed it on 2026-12-16: the signal comes with "Next", and a press before any signal is a false start. Steps: DesktopPlayer picks Content 100; DesktopHost clicks "Next" twice; PhonePlayer buzzes; DesktopHost clicks "Wrong -100"; DesktopPlayer presses the buzzer before DesktopHost clicks "Next". Seen: between the verdict and "Next", DesktopPlayer's button read "Buzz in!" (accessible name "Not the signal yet - pressing now is a false start"); the press turned it to "False start", disabled. DesktopHost then clicked "Next" and the button stayed "False start" until the 3 seconds were up, then read "Buzz in!".
3. **The two "Ready" counts at the end of a round disagree - Reproduced; fixed on 2026-12-17.** TC-12's test now checks both counts on the host's screen. Steps: play round 1 to its end (TC-12) with two players in a room of four seats. Seen: the stage on every screen read "Ready 0 of 2" while DesktopHost's panel under "Next round" read "Ready 0 of 4"; after DesktopPlayer clicked "I'm ready" they read "Ready 1 of 2" and "Ready 1 of 4". The host's count includes the two empty seats.
4. **Emptying the board with "Edit the board" leaves the round stuck - Reproduced; open bug.** Pinned by an expected-failure test in `known-bugs.spec.ts`. Steps: with questions played, DesktopHost clicks "Tools", "Edit the board", takes off every remaining cell, and clicks "Done". Seen: every screen showed the theme names with no cells, DesktopPlayer still carried "Choosing the next question", DesktopHost had no "Next", and the round did not end. After 65 more seconds nothing had changed. When DesktopHost then put one cell (Content 200) back, the expired pick clock picked it at once and the feed said "DesktopPlayer: time's up - a random question, «Content» for 200". The host has no way to end a round they emptied by hand other than "Go to round" in Tools (not tried).
5. **Who wins a near tie depends on each device's own time of the press - Could not test live.** Seen: two presses sent together gave exactly one winner on every screen each time (3.19 s against 3.21 s, the earlier won; 1.53 s against 1.53 s, DesktopPlayer won). All four browsers run on one machine with the same clock, so a device whose clock is out of step could not be simulated; whether such a device could win a race it lost in real time stays open.
6. **Names that differ from what is on screen (for automation) - Reproduced; two bugs.** The buzzer's name is an open accessibility bug, pinned by an expected-failure test in `known-bugs.spec.ts`. The hyphen in the seat card's score was fixed on 2026-12-17; every test that checks a negative score now expects the true minus. Seen: before the buzzers open the button shows "Buzz in!" but a role-and-name locator for "Buzz in!" finds nothing, because its accessible name is "Not the signal yet - pressing now is a false start". The judging pad's buttons and the verdict on the seat cards use a true minus sign ("Wrong −100", "−100"), while the score on the seat card uses a hyphen-minus ("-100").
7. **The turn-to-pick mark stays up while nobody is picking - Reproduced; open bug (trivial).** TC-12's test checks today's wrong mark, with a comment naming the bug, so it fails the day it is fixed. Seen: on the "Round 1 is over" screen PhonePlayer's seat card still carried "Choosing the next question". In round 2 the mark moved to DesktopPlayer. Probably only a display question: should the mark show while no pick is possible?

### 7. Automation coverage

Which cases the e2e suite already runs, from `packages/e2e/tests/`. A case marked Partly has a test that covers part of its steps.

| Case | Covered by | Status |
|---|---|---|
| TC-01 | `core.spec.ts` - a question is picked, buzzed, judged and scored on every screen | Covered |
| TC-02 | `core-loop/only-picker-picks.spec.ts` - written by the Playwright generator agent, then reviewed | Covered |
| TC-03 | `core-loop/wrong-answer-lets-other-in.spec.ts` - written by the Playwright generator agent, then reviewed | Covered |
| TC-04 | `core-loop/both-wrong-nobody-wins.spec.ts` - written by the Playwright generator agent, then reviewed | Covered |
| TC-05 | `core.spec.ts` - a wrong answer that gives the other away ends the question, nobody else let in | Covered |
| TC-06 | `core-loop/false-start.spec.ts` - written by the Playwright generator agent, then reviewed | Covered |
| TC-07 | `core-loop/simultaneous-presses.spec.ts` - written by the Playwright generator agent, then reviewed | Covered |
| TC-08 | `core-loop/time-runs-out.spec.ts` - written by the Playwright generator agent, then reviewed | Covered |
| TC-09 | `core.spec.ts` - a question skipped by mistake is given to a player from its line in the chat | Partly |
| TC-10 | `core.spec.ts` - the host doubles a right answer with one tap | Covered |
| TC-11 | `core-loop/typed-answer.spec.ts` - written by the Playwright generator agent, then reviewed | Covered |
| TC-12 | `core-loop/round-ends-next-begins.spec.ts` - written by the Playwright generator agent, then reviewed | Covered |
| TC-13 | `core.spec.ts` - a buzz shows at once on the phone, and gives the button back if no verdict comes | Partly |
| TC-14 | `core.spec.ts` - TC-01's test checks the score and the board on DesktopWatcher's screen | Partly |

The open bugs from section 6 are pinned in `known-bugs.spec.ts`: each test checks what should happen and is marked `test.fail()`, so it passes while the bug is there and turns red the day the fix lands.
