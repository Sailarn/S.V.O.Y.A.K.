# S.V.O.Y.A.K. - Question kinds and appeals test plan

## Application Overview

### Application under test

S.V.O.Y.A.K. is a team quiz in the SIGame / Jeopardy format. Beyond the plain question (see `core-loop.md`), a pack can hold questions that play differently. This plan covers two of them, a number answer that the game judges by itself and a question for everyone, plus the appeal a player makes against a wrong verdict.

### Scope

- A number answer with a margin, judged by the game, not the host.
- A question for everyone: every player writes an answer, the host judges each one silently, then sums up.
- An appeal: a player judged wrong says their answer was right and the other players vote.

### Out of scope

Cat in the bag, auction, no risk, stakes for everyone, lettered options and picture-point answers, the final round, media in questions, and the Ukrainian and Russian translations.

### Environment

- The e2e test server and client from `packages/e2e/playwright.config.ts`, with their own ports and empty data on each run.
- Roles: **DesktopHost** (desktop), **DesktopPlayer** (desktop), **PhonePlayer** (phone layout), **DesktopWatcher** (desktop).
- Every case starts from the seated table: the game made from the test pack, everyone joined, the game started, and round 1's board up with DesktopPlayer to pick first (see `join-and-seats.md`, TC-01 to TC-03).

### Test data

The repo's test pack, `fixtures/test-pack/content.xml`:

- **Numbers 100** (round 1): "A number answer. In what year did the First World War begin?" Right answer 1914, margin 2, so 1912 to 1916 is right.
- **Content 100** (round 1): "Text only. What is 2 + 2?" Right answer 4.
- **Stakes 300** (round 2, "Specials"): a question for everyone, "For everyone: each writes an answer. Name any planet." Right answer "Any planet".

### Conventions

- Button names are the visible English labels; test code takes them from `en.json`. One label has a long dash in the app; this plan writes it as a plain hyphen: "Wrong - show the answer".
- A seat card is a player's card in the row of seats, with their name and score.
- Each case names the e2e test that automates it. These cases are written from the existing suite, so every one is automated.

## Test Scenarios

### 1. Number answers

#### 1.1. TC-01 A number answer is judged by the game: outside the margin is wrong, inside it is right

**Priority:** High | **Type:** Positive and negative | **Roles:** DesktopHost, DesktopPlayer, PhonePlayer, DesktopWatcher

**Preconditions:** The seated table; DesktopPlayer is choosing.

**Steps:**
  1. DesktopPlayer clicks the cell Numbers 100. DesktopHost clicks "Next" twice: once to show the question, once to open the buzzers.
    - expect: Both players have an enabled "Buzz in!" button.
  2. PhonePlayer presses "Buzz in!", types "1920" in "Answer" and taps "Send".
    - expect: The game judges it without the host: 1920 is 6 years off, outside the margin of 2, so it is wrong.
    - expect: PhonePlayer's seat card shows -100 on DesktopWatcher's screen.
    - expect: The "Guesses" area on DesktopWatcher's screen lists 1920.
  3. DesktopHost clicks "Next" until DesktopPlayer's "Buzz in!" is enabled again.
    - expect: The buzzers open again for the player who is left.
  4. DesktopPlayer presses "Buzz in!", types "1913" and clicks "Send".
    - expect: 1913 is 1 year off, inside the margin, so the game judges it right.
    - expect: DesktopPlayer's seat card shows 100 on DesktopWatcher's screen.

**Automated by:** `numbers.spec.ts` - a number answer is judged by the game: off by more than the margin is wrong, within it right.

### 2. Questions for everyone

#### 2.1. TC-02 The host judges everyone's answers as they come, silently, and sums up at will

**Priority:** High | **Type:** Positive | **Roles:** DesktopHost, DesktopPlayer, PhonePlayer, DesktopWatcher

**Preconditions:** The seated table; DesktopPlayer is choosing.

**Steps:**
  1. DesktopHost clicks "Tools", "Go to round", "Round 2 · Specials" and "Go", then presses Escape.
    - expect: Round 2's board is up, with the theme "Stakes".
  2. DesktopPlayer clicks the cell Stakes 300. DesktopHost clicks "Next" card by card until the question is up.
    - expect: Both players have an "Answer" field they can type in.
  3. DesktopPlayer types "Mars" and clicks "Send".
    - expect: DesktopHost sees «Mars» in their panel.
  4. While PhonePlayer is still writing, DesktopHost clicks DesktopPlayer's answer and then "Right".
    - expect: DesktopPlayer's entry in the host's panel is marked "Right".
    - expect: The table sees nothing yet: DesktopPlayer's seat card still shows 0 on DesktopWatcher's screen.
  5. DesktopHost clicks "End writing".
    - expect: PhonePlayer's "Answer" field can no longer be typed in. The question stays up: ending the writing moves on to judging, not past the question.
  6. DesktopHost clicks "Sum up".
    - expect: The verdicts are applied: DesktopPlayer's seat card shows 300 on DesktopWatcher's screen.
    - expect: DesktopHost's panel shows "Next".

**Automated by:** `everyone.spec.ts` - the host judges everyone's answers as they come, silently, and sums up at will, as in SIGame.

### 3. Appeals

#### 3.1. TC-03 A player judged wrong appeals, the table votes the answer right, and the score turns round

**Priority:** High | **Type:** Positive | **Roles:** DesktopHost, DesktopPlayer, PhonePlayer, DesktopWatcher

**Preconditions:** The seated table; DesktopPlayer is choosing.

**Steps:**
  1. DesktopPlayer clicks the cell Content 100. DesktopHost clicks "Next".
    - expect: The question "What is 2 + 2?" is up on PhonePlayer's phone.
  2. DesktopHost clicks "Next" to open the buzzers. PhonePlayer presses "Buzz in!".
  3. DesktopHost clicks "Wrong - show the answer".
    - expect: PhonePlayer's seat card shows -100 on DesktopWatcher's screen.
  4. PhonePlayer taps "Appeal".
    - expect: DesktopWatcher sees "PhonePlayer: “my answer was right”".
  5. DesktopPlayer votes "Right".
    - expect: The appeal is upheld: the -100 is undone and the price is given, so PhonePlayer's seat card shows 100.
    - expect: The appeal's line "PhonePlayer: “my answer was right”" is gone from DesktopWatcher's screen.

**Automated by:** `appeal.spec.ts` - a player judged wrong appeals, the table votes the answer right, and the score turns round, as in SIGame.

## Automation coverage

| Case | Covered by | Status |
|---|---|---|
| TC-01 | `numbers.spec.ts` | Covered |
| TC-02 | `everyone.spec.ts` | Covered |
| TC-03 | `appeal.spec.ts` | Covered |
