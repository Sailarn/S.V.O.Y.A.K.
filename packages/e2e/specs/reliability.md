# S.V.O.Y.A.K. - Connections, loading and sound test plan

## Application Overview

### Application under test

S.V.O.Y.A.K. is played live: one server holds the room, and every screen follows it over a WebSocket. Phones lose their connection, go into the background and get reloaded; some screens open with their sound blocked by the browser. This plan covers how the game holds up: what a screen is sent, how it gets back into the game, how media is loaded ahead, and how a muted screen is told so.

### Scope

- Loading a round's media ahead, and saying so in the chat.
- What the server sends a screen: the whole room once on joining, then only small changes.
- A press shown at once on a slow connection, and the button given back if no verdict comes.
- A phone whose connection died in the background getting back in by itself.
- A phone reloaded mid-game keeping its seat and score.
- A screen whose sound the browser blocked, and the one click that turns it on.

### Out of scope

Load and capacity, the server restarting, network conditions other than a held-back or dead connection, media playback itself, and the Ukrainian and Russian translations.

### Environment

- The e2e test server and client from `packages/e2e/playwright.config.ts`, with their own ports and empty data on each run.
- Roles: **DesktopHost** (desktop), **DesktopPlayer** (desktop), **PhonePlayer** (phone layout), **DesktopWatcher** (desktop).
- Every case starts from the seated table: the game made from the test pack, everyone joined, the game started, round 1's board up with DesktopPlayer to pick first (see `join-and-seats.md`).
- Bad networks are made by routing PhonePlayer's WebSocket through the test: it can hold back the server's messages (a slow network) or cut the connection without the page noticing (a phone in the background).

### Test data

The repo's test pack, `fixtures/test-pack/content.xml`. The cell used is Content 100, "Text only. What is 2 + 2?", right answer 4.

### Conventions

- Button names are the visible English labels; test code takes them from `en.json`. One label has a long dash in the app; this plan writes it as a plain hyphen: "Not connected - the seat is kept".
- A seat card is a player's card in the row of seats; "away" means it carries "Not connected - the seat is kept".
- Each case names the e2e test that automates it. These cases are written from the existing suite, so every one is automated.

## Test Scenarios

### 1. Loading and updates

#### 1.1. TC-01 Every screen says in the chat when it has loaded the round's media

**Priority:** Medium | **Type:** Positive | **Roles:** DesktopHost, DesktopPlayer, PhonePlayer, DesktopWatcher

**Preconditions:** The seated table.

**Steps:**
  1. DesktopHost opens "Chat and events".
    - expect: The chat has "DesktopPlayer: round 1 media loaded", "PhonePlayer: round 1 media loaded" and "DesktopWatcher: round 1 media loaded".

**Automated by:** `preload.spec.ts` - every screen says in the chat when it has loaded the round's media, as in SIGame.

#### 1.2. TC-02 A screen is sent the room as it joins, then only small changes while a question plays

**Priority:** Medium | **Type:** Positive (performance) | **Roles:** DesktopHost, DesktopPlayer, PhonePlayer, DesktopWatcher

**Preconditions:** The seated table. The test records every WebSocket message DesktopWatcher receives.

**Steps:**
  1. DesktopWatcher reloads.
    - expect: The board is back, with Content 100.
  2. DesktopPlayer picks Content 100; DesktopHost clicks "Next" twice; PhonePlayer presses "Buzz in!"; DesktopHost clicks "Right".
    - expect: DesktopWatcher sees PhonePlayer's score 100.
  3. Look at what DesktopWatcher was sent.
    - expect: The whole room exactly once, as it joined, and never again.
    - expect: At least 4 change messages, each under 5,000 bytes. A whole room is about 50 to 100 KB, a change a few hundred bytes.

**Automated by:** `updates.spec.ts` - a screen is sent the room as it joins, then only patches while a question plays.

### 2. Bad connections

#### 2.1. TC-03 A press shows at once on the phone, and gives the button back if no verdict comes

**Priority:** High | **Type:** Negative (network) | **Roles:** DesktopHost, DesktopPlayer, PhonePlayer

**Preconditions:** The seated table; PhonePlayer's page reloaded with its WebSocket routed through the test.

**Steps:**
  1. DesktopPlayer picks Content 100; DesktopHost clicks "Next" twice.
    - expect: PhonePlayer's "Buzz in!" is enabled.
  2. The test starts holding back everything the server sends PhonePlayer. PhonePlayer presses "Buzz in!".
    - expect: The button turns to "Buzzed" at once, without waiting for the server.
    - expect: Within 4 seconds, with no answer from the server, "Buzz in!" is enabled again: the phone is not left stuck.

**Automated by:** `core.spec.ts` - the core game - a buzz shows at once on the phone, and gives the button back if no verdict comes.

#### 2.2. TC-04 A phone back from the background, its connection dead, is back in the game by itself

**Priority:** High | **Type:** Negative (network) | **Roles:** DesktopHost, DesktopPlayer, PhonePlayer

**Preconditions:** The seated table; PhonePlayer's page reloaded with its WebSocket routed through the test.

**Steps:**
  1. Look at PhonePlayer's seat card on DesktopHost's screen.
    - expect: It is not away.
  2. The test cuts PhonePlayer's connection on the server's side without telling the page, as happens to a phone in the background.
    - expect: PhonePlayer's seat card on DesktopHost's screen turns away ("Not connected - the seat is kept").
    - expect: Once the grace time is up, the game pauses: DesktopHost gets "Resume".
  3. PhonePlayer's page becomes visible again, as when the phone is unlocked.
    - expect: PhonePlayer reconnects by itself: the seat card is no longer away.
  4. DesktopHost clicks "Resume"; DesktopPlayer picks Content 100; DesktopHost clicks "Next".
    - expect: PhonePlayer sees "What is 2 + 2?": the phone is fully back in the game.

**Automated by:** `core.spec.ts` - the core game - a phone back from the background, its connection dead, is back in the game by itself.

#### 2.3. TC-05 A player who reloads their phone is back in their seat, score and all

**Priority:** High | **Type:** Positive | **Roles:** DesktopHost, DesktopPlayer, PhonePlayer, DesktopWatcher

**Preconditions:** The seated table.

**Steps:**
  1. PhonePlayer answers Content 100 right, as in `core-loop.md` TC-01; DesktopHost clicks "Next".
    - expect: PhonePlayer has 100 and the turn to pick.
  2. PhonePlayer reloads the page.
    - expect: On DesktopHost's screen, PhonePlayer's seat card carries "Choosing the next question" and is not away.
    - expect: DesktopWatcher sees PhonePlayer's score 100.
  3. PhonePlayer taps Content 200.
    - expect: Content 200 opens and is gone from DesktopWatcher's board: the reloaded phone can still pick.

**Automated by:** `core.spec.ts` - the core game - a player who reloads their phone is back in their seat, score and all.

### 3. Sound

#### 3.1. TC-06 A screen whose sound is off says so, and one click turns it on

**Priority:** Medium | **Type:** Positive | **Roles:** DesktopWatcher

**Preconditions:** The seated table. DesktopWatcher's click to join also unlocked its sound.

**Steps:**
  1. Look at DesktopWatcher's screen.
    - expect: No "Turn sound on" button: the sound is on.
  2. DesktopWatcher reloads, and nobody touches the page.
    - expect: The browser blocks sound on a page nobody has touched, and the screen says so with "Turn sound on". This is a watcher's screen left on after a reload.
  3. DesktopWatcher clicks "Turn sound on".
    - expect: The button is gone.

**Automated by:** `sound.spec.ts` - a screen whose sound is off says so, and one click turns it on.

## Automation coverage

| Case | Covered by | Status |
|---|---|---|
| TC-01 | `preload.spec.ts` | Covered |
| TC-02 | `updates.spec.ts` | Covered |
| TC-03 to TC-05 | `core.spec.ts` | Covered |
| TC-06 | `sound.spec.ts` | Covered |
