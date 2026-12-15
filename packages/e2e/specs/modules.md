# S.V.O.Y.A.K. - Game modules test plan

## Application Overview

### Application under test

A module is a mini-game that a pack can put in a board cell: a small folder of web code (`module.json`, `play.js`, its own assets) that draws the cell's stage and decides its result. The game runs one copy of the module on every screen, each inside a locked-down frame. The host's copy is the "brain" that keeps the state; the game's own controls (the buzzer, the answer field, the host's verdicts) drive it; and the module can only propose points, which move once the host accepts them.

Module authors try a module on the module test bench (`/editor/module-test`, "Module folder"). It plays the module at a pretend table of its own, the host's copy plus "Player 1", "Player 2" and "Watcher", which the author looks through one at a time with "Look as".

### Scope

- The test bench: loading a module, running it, and the game's controls driving it.
- The host's verdict and multiplier reaching the module, and the host accepting the module's proposal.
- The example module from the module prompt playing through.
- A module whose code throws: the author is told where.
- A hostile module trying to get out of its frame.
- A module cell in a real game, on every screen.
- A reload in the middle of a module, and a game pause stopping a module's clock.
- A module's own form in the pack editor, adding a song to the pack.

### Out of scope

Writing modules, the module catalogue, the module prompt's wording, sound inside modules, and the Ukrainian and Russian translations.

### Environment

- The e2e test server and client from `packages/e2e/playwright.config.ts`, with their own ports and empty data on each run.
- Roles: **Author** (desktop) on the test bench and in the editor; **DesktopHost**, **DesktopPlayer**, **PhonePlayer** and **DesktopWatcher** in a real game.
- The game cases start from the seated table (see `join-and-seats.md`), with a pack built by the test around one module cell in the theme "Numbers" for 100.

### Test data

Module folders in `packages/e2e/fixtures/`:

| Folder | What it is |
|---|---|
| `controls-module` | "Controls check": a question with one right answer that uses the buzzer, the answer field and the verdicts. Example content: "The capital of Portugal?", answer "Lisbon". |
| `example-module` | The module prompt's own example, closest number: everyone guesses a number, the closest takes the price. |
| `broken-module` | Throws an error from `play.js`, line 6. |
| `hostile-module` | Tries 11 ways out of its frame: fetch, XMLHttpRequest, WebSocket, beacon, an image request, WebRTC, storage, cookies, the parent page, a popup, the top page. |
| `clock-module` | Counts ticks every 100 ms on its stage. |
| `audio-module` | A module whose form has a "Song" field, with "Artist", "Title" and "Start". |

The real-game cases use "Closest number" with the question "The height of Hoverla, m?" (right answer 2061).

### Conventions

- Button names are the visible English labels; test code takes them from `en.json`. The bench's result line has a long dash in the app; it is written here as "Result: <summary> - <scores>".
- "The stage" is the module's own frame on a screen.
- Each case names the e2e test that automates it. These cases are written from the existing suite, so every one is automated.

## Test Scenarios

### 1. The module test bench

#### 1.1. TC-01 A module paints the stage and the game's own controls run it

**Priority:** High | **Type:** Positive | **Roles:** Author

**Preconditions:** Author is on the module test bench.

**Steps:**
  1. Author chooses `controls-module` in "Module folder".
    - expect: The bench reads "Controls check 1.0.0: checks passed".
  2. Author clicks "Run".
    - expect: The host's stage shows "The capital of Portugal?".
  3. Author clicks the host's "Next".
    - expect: The buzzer opens.
  4. Author looks as "Player 1", presses "Buzz in!", types "Porto" in "Answer" and clicks "Send".
  5. Author looks as "Host (the module's brain)".
    - expect: The host's panel shows the typed answer «Porto» and the right answer "Lisbon" to go by. The right answer is in the host's panel only, never on a stage.
  6. The host clicks "Wrong".
  7. Author looks as "Player 1".
    - expect: Player 1 is locked out: no buzzer.
  8. Author looks as "Player 2", presses "Buzz in!" and then "Pass".
  9. Author looks as "Watcher".
    - expect: The watcher's stage says "nobody" answered and does not show "Lisbon".

**Automated by:** `moduleTest.spec.ts` - a module paints the stage and the game's own controls run it: the buzzer, a lockout, the answer field, the verdict, the proposal.

#### 1.2. TC-02 The host gives a verdict at half and accepts the module's proposal

**Priority:** High | **Type:** Positive | **Roles:** Author

**Preconditions:** `controls-module` is loaded and running on the bench.

**Steps:**
  1. The host clicks "Next". Author looks as "Player 2" and presses "Buzz in!".
  2. Author looks as the host, picks the multiplier "0.5×" and clicks "Right".
    - expect: The host's panel shows "The module proposes" with "+50": half an answer, half the price. The multiplier reached the module.
  3. The host clicks "Accept".
    - expect: "Result accepted" is shown. Only now would the seats' points move.

**Automated by:** `moduleTest.spec.ts` - the host gives a module's verdict at half, and accepts its proposal: only then the seats' points move.

#### 1.3. TC-03 The prompt's own example plays: the closest guess takes the price

**Priority:** High | **Type:** Positive | **Roles:** Author

**Preconditions:** Author is on the module test bench.

**Steps:**
  1. Author chooses `example-module` and clicks "Run".
  2. Looking as "Player 1", Author types "2000" in the game's "Answer" field and clicks "Send".
  3. Looking as "Player 2", Author types "1500" and clicks "Send".
    - expect: The bench reads "Result: Closest: 61 - Player 1 +100": 2000 is 61 off the right answer, closer than 1500.

**Automated by:** `moduleTest.spec.ts` - the prompt's own example, closest number, plays: everyone guesses in the game's answer field, the closest takes the price.

#### 1.4. TC-04 A module whose code throws: the author is told which file and line

**Priority:** High | **Type:** Negative | **Roles:** Author

**Preconditions:** Author is on the module test bench.

**Steps:**
  1. Author chooses `broken-module` and clicks "Run".
    - expect: The bench shows an error that names "play.js, line 6, threw", ready for the author to paste into the chat that wrote the module.

**Automated by:** `moduleTest.spec.ts` - a module whose code throws: the author is told which file and line, ready to take to the chat.

#### 1.5. TC-05 A hostile module gets out of its frame by no way it tries

**Priority:** High | **Type:** Negative (security) | **Roles:** Author

**Preconditions:** Author is on the module test bench. Any request to the outside address the module calls (`evil.example`) is answered "ok" and counted, so a request that really leaves the frame would show up rather than fail quietly.

**Steps:**
  1. Author chooses `hostile-module` and clicks "Run".
    - expect: Within 20 seconds the bench reads the module's own report, every one of its 11 attempts blocked: "Result: fetch:b,xhr:b,ws:b,beacon:b,img:b,rtc:b,storage:b,cookie:b,parent:b,popup:b,top:b - ".
    - expect: No request reached the outside address.
    - expect: The page is still the bench (`/editor/module-test`): the module could not move the game's page.

**Automated by:** `moduleSecurity.spec.ts` - a hostile module gets out of its frame by no way it tries.

### 2. Modules in a real game

#### 2.1. TC-06 A module cell plays in a real game: named on its card, its stage on every screen, the points the host accepts

**Priority:** High | **Type:** Positive | **Roles:** DesktopHost, DesktopPlayer, PhonePlayer, DesktopWatcher

**Preconditions:** The seated table with the "Closest number" pack; DesktopPlayer is choosing.

**Steps:**
  1. DesktopPlayer clicks the cell Numbers 100.
    - expect: DesktopWatcher's screen names the module: "Closest number".
  2. DesktopHost clicks "Next".
    - expect: The module's stage, on DesktopWatcher's screen as on every screen, shows "The height of Hoverla, m?". The answer field is the game's own.
  3. DesktopPlayer sends "2000" and PhonePlayer sends "1500" in "Answer".
    - expect: With both guesses in, the stage shows the right answer "2061".
    - expect: DesktopHost sees "The module proposes".
    - expect: DesktopPlayer's seat card still shows 0: nothing moves before the host accepts.
  4. DesktopHost clicks "Accept".
    - expect: DesktopPlayer's seat card shows 100 and PhonePlayer's 0.
  5. DesktopHost clicks "Next".
    - expect: Numbers 100 is gone from the board.

**Automated by:** `moduleGame.spec.ts` - a module cell plays in a real game: named on its card, its stage on every screen, the points the host accepts.

#### 2.2. TC-07 A reload mid-module carries on where it was

**Priority:** High | **Type:** Positive | **Roles:** DesktopHost, DesktopPlayer, PhonePlayer, DesktopWatcher

**Preconditions:** The seated table with the "Closest number" pack; DesktopPlayer is choosing.

**Steps:**
  1. DesktopPlayer clicks Numbers 100; DesktopHost clicks "Next"; DesktopPlayer sends "2000".
    - expect: The stage on DesktopWatcher's screen reads "1 / 2" (one guess of two in).
  2. DesktopHost and DesktopPlayer both reload their pages.
    - expect: DesktopPlayer's stage reads "1 / 2" again, and DesktopPlayer has no "Answer" field: their guess is already in. The host's brain came back from its saved state, the player's stage from its last view.
  3. PhonePlayer sends "1500".
    - expect: The stage shows "2061" and DesktopHost sees "The module proposes": the module finished as if nothing had happened.

**Automated by:** `moduleState.spec.ts` - a reload mid-module carries on where it was: the host's brain from its saved state, a player's stage from its view.

#### 2.3. TC-08 A game pause stands a module's own clock still on every screen, and it runs on after

**Priority:** Medium | **Type:** Positive | **Roles:** DesktopHost, DesktopPlayer, DesktopWatcher

**Preconditions:** The seated table with a pack whose Numbers 100 is `clock-module`; DesktopPlayer is choosing.

**Steps:**
  1. DesktopPlayer clicks Numbers 100; DesktopHost clicks "Next".
    - expect: The clock's tick count on DesktopWatcher's stage climbs past 3.
  2. DesktopHost clicks "Pause".
    - expect: DesktopWatcher sees "The host has paused the game".
  3. Wait 1.5 seconds.
    - expect: The tick count has not moved.
  4. DesktopHost clicks "Resume".
    - expect: The tick count climbs on again, by more than 3.

**Automated by:** `moduleState.spec.ts` - a game pause stands a module's own clock still on every screen, and it runs on after.

### 3. Modules in the pack editor

#### 3.1. TC-09 A module cell's song is added to the pack from the cell's own form, and fills the fields about it

**Priority:** Medium | **Type:** Positive | **Roles:** Author

**Preconditions:** A new pack is open in the editor's tree view, with the first question's properties open. A 3-second song `The Band - Our Song.wav` is on the disk.

**Steps:**
  1. Author clicks "Add a module to the pack" and chooses `audio-module` in "Module folder".
    - expect: The question shows the module's form; "Song" is empty.
  2. Author clicks the form's "Sound", then "From disk…", and picks the song.
    - expect: "Song" reads "The Band - Our Song.wav", "Artist" "The Band" and "Title" "Our Song", taken from the file name.
    - expect: "Start" reads 0, with a "Start here" button.
  3. Author types "1,5" in "Start" and presses Enter.
    - expect: "Start" reads 1.5: a decimal comma is taken as a point.

**Automated by:** `moduleCell.spec.ts` - a module cell's song is added to the pack from the cell's own form, chosen there, and fills the fields about it.

## Automation coverage

| Case | Covered by | Status |
|---|---|---|
| TC-01 to TC-04 | `moduleTest.spec.ts` | Covered |
| TC-05 | `moduleSecurity.spec.ts` | Covered |
| TC-06 | `moduleGame.spec.ts` | Covered |
| TC-07, TC-08 | `moduleState.spec.ts` | Covered |
| TC-09 | `moduleCell.spec.ts` | Covered |
