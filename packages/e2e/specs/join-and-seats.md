# S.V.O.Y.A.K. - Joining and seats test plan

## Application Overview

### Application under test

S.V.O.Y.A.K. is a team quiz in the SIGame / Jeopardy format. A host makes a game from a pack, and everyone else joins it by link or PIN, with no account. This plan covers getting people into a game: making the game, joining it, starting it, and the seats and names around the table.

### Scope

- Making a game from a pack, private (by link only) or listed in the public game list.
- Joining by the room's link as a player or a watcher.
- Starting the game and choosing who picks first.
- The public game list on the join screen updating by itself.
- The host adding and removing a seat while the game runs.
- A player renaming themselves, and the host accepting the new name.

### Out of scope

Joining by PIN or QR code, accounts and profile pictures, the lobby's settings tabs other than **Access**, reconnects (see `reliability.md`), and the Ukrainian and Russian translations.

### Environment

- The e2e test server and client from `packages/e2e/playwright.config.ts`, with their own ports and empty data on each run.
- Roles, each a browser context of its own: **DesktopHost** (desktop), **DesktopPlayer** (desktop), **PhonePlayer** (phone layout), **DesktopWatcher** (desktop), and **Guest** (phone layout, someone not yet in any game).
- Every person starts signed in with a name and the app in English.

### Test data

The repo's test pack, `fixtures/test-pack/content.xml`. Game names carry the time (`Game 1765...`) so a run never meets a game from an earlier one.

### Conventions

- Button names are the visible English labels; test code takes them from `en.json`.
- "Every screen" means the screens of everyone in the game.
- Each case names the e2e test that automates it. These cases are written from the existing suite, so every one is automated (see the table at the end).

## Test Scenarios

### 1. Making and joining a game

#### 1.1. TC-01 The host makes a private game from a pack and lands in its room

**Priority:** High | **Type:** Positive | **Roles:** DesktopHost

**Preconditions:** DesktopHost is on the main menu.

**Steps:**
  1. DesktopHost clicks "New game".
    - expect: The new-game screen opens with a pack picker.
  2. DesktopHost chooses the test pack's `.siq` file and types a name in "Game name".
  3. DesktopHost clicks "Create".
    - expect: The browser moves to the room's address (`/room/...`). The game is private: it is not in the public list unless "In the game list" was switched on.

**Automated by:** `createGame()` in `support/table.ts`, which every table test and `seed.spec.ts` run first.

#### 1.2. TC-02 Players and a watcher join by the room's link and take their roles

**Priority:** High | **Type:** Positive | **Roles:** DesktopHost, DesktopPlayer, PhonePlayer, DesktopWatcher

**Preconditions:** TC-01 is done; DesktopHost has the room's link.

**Steps:**
  1. DesktopPlayer opens the link and clicks "Player".
    - expect: DesktopPlayer's seat card appears in the row of seats on DesktopHost's screen.
  2. PhonePlayer opens the link on the phone and taps "Player".
    - expect: PhonePlayer's seat card appears on DesktopHost's screen.
  3. DesktopWatcher opens the link and clicks "Watcher".
    - expect: DesktopWatcher is in the room without a seat; the empty seats stay "Seat 3" and "Seat 4".

**Automated by:** `seed.spec.ts` - seed; `seatTable()` in `support/table.ts`.

#### 1.3. TC-03 The host starts the game and chooses who picks first

**Priority:** High | **Type:** Positive | **Roles:** DesktopHost, DesktopPlayer, PhonePlayer

**Preconditions:** TC-02 is done; two players are seated.

**Steps:**
  1. DesktopHost clicks "Start the game".
    - expect: The opening show starts on every screen.
  2. DesktopHost clicks "Next" card by card through the show.
    - expect: With every score at 0, DesktopHost is asked who picks first, one button per seated player.
  3. DesktopHost clicks "DesktopPlayer".
    - expect: Round 1's board comes up on every screen and DesktopPlayer's seat card carries "Choosing the next question".

**Automated by:** `seed.spec.ts` - seed; `startGame()` in `support/table.ts`.

#### 1.4. TC-04 A new public game shows up on an open join screen by itself

**Priority:** Medium | **Type:** Positive | **Roles:** Guest, DesktopHost

**Preconditions:** None.

**Steps:**
  1. Guest opens the join screen (`/join`) on the phone.
    - expect: The new game's name is not in the list.
  2. DesktopHost makes a game with that name, opens the "Access" tab and switches on "In the game list", then clicks "Create".
  3. Guest waits without reloading.
    - expect: The game's name appears in Guest's list. The screen never asks the server again by itself, so only the server's own message can have brought it in.

**Automated by:** `join.spec.ts` - a new public game shows up on an open join screen by itself.

### 2. Seats and names in a running game

#### 2.1. TC-05 The host adds a seat and takes one away in a running game

**Priority:** Medium | **Type:** Positive | **Roles:** DesktopHost, DesktopPlayer, PhonePlayer

**Preconditions:** The table is seated and the game started (TC-01 to TC-03). The room has the default 4 seats; DesktopPlayer is in seat 1 and PhonePlayer in seat 2.

**Steps:**
  1. DesktopHost clicks "Tools", then "Seats", then "Add a seat", and closes the dialog with Escape.
    - expect: A fifth seat, "Seat 5", appears in the row of seats.
  2. DesktopHost opens "Tools", "Seats" again, clicks "Remove seat 2" and confirms with "Remove", then presses Escape.
    - expect: PhonePlayer's seat card is gone; DesktopPlayer's is still there.
    - expect: There is no "Seat 5" any more: the room is back to four seats.

**Automated by:** `seats.spec.ts` - the host adds a seat and takes one away in a running game, as in SIGame.

#### 2.2. TC-06 A player renames themselves from the game, and the host accepts the new name

**Priority:** Medium | **Type:** Positive | **Roles:** PhonePlayer, DesktopHost

**Preconditions:** The table is seated and the game started.

**Steps:**
  1. PhonePlayer taps "Profile · PhonePlayer", types "Kitty" in "Name" and taps "Save".
    - expect: On DesktopHost's screen the seat card reads "Kitty", with the old name "PhonePlayer" still shown under it: a new name waits for the host.
  2. DesktopHost clicks "Accept the name «Kitty»" on that seat card.
    - expect: The old name disappears from the seat card; the seat is now just "Kitty".
    - expect: PhonePlayer's profile dialog is closed.

**Automated by:** `names.spec.ts` - a player renames themselves from the game, and the host accepts the new name.

## Automation coverage

| Case | Covered by | Status |
|---|---|---|
| TC-01 | `support/table.ts` - `createGame()`, run by every table test | Covered |
| TC-02 | `seed.spec.ts`; `support/table.ts` - `seatTable()` | Covered |
| TC-03 | `seed.spec.ts`; `support/table.ts` - `startGame()` | Covered |
| TC-04 | `join.spec.ts` | Covered |
| TC-05 | `seats.spec.ts` | Covered |
| TC-06 | `names.spec.ts` | Covered |
