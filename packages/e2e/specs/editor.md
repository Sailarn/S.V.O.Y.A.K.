# S.V.O.Y.A.K. - Pack editor test plan

## Application Overview

### Application under test

S.V.O.Y.A.K. has a pack editor in the browser: an author opens a `.siq` pack from the disk or starts a new one, builds rounds, themes and questions with text, pictures, sound and video, and saves it back to the disk for the game to read. The editor has two views of a pack, a tree and tiles laid out like the game's board, and a media editor for cutting songs and clips. It is a desktop tool; a phone gets no editor.

### Scope

- Opening, renaming, undo and redo, saving, and getting unsaved work back after the page is gone.
- Building a new pack: rounds, themes, questions, prices, a theme's own question.
- Questions with a picture, options A to D, links to pictures on the internet.
- Normalizing a pack: links and odd formats made into files, oversized pictures scaled down.
- Copying and moving questions within a pack and across packs, and reordering pack tabs.
- The tiles view, the short and full question cards, the side panel, warnings, the typography fix.
- The preview of a question as players will see it.
- A theme played in order, carried into a real game.
- The media editor cutting a song into parts.

### Out of scope

Sound and video playback inside questions, the editor's keyboard shortcuts other than undo, redo, copy and paste, the editor's other tools and actions, the Ukrainian and Russian translations, and browsers other than Chromium.

### Environment

- The e2e test server and client from `packages/e2e/playwright.config.ts`, with their own ports and empty data on each run.
- Roles: **Author** (desktop, the person using the editor), and for the case that plays a pack, **DesktopHost**, **DesktopPlayer**, **PhonePlayer** and **DesktopWatcher**. **Player** (phone layout) for the phone case.
- Chrome's own file pickers cannot be driven by a test, so the tests give the page a stand-in: one "file on disk" that every open returns and every save writes into. Everything else (the working copy in the browser's private storage, the editor, the screen) is the browser's own.
- Pictures for questions come from `fixtures/test-pack/media/Images/`.
- Two cases need `ffmpeg` on the machine and are skipped without it (TC-12, TC-13).
- A small local web server stands in for "the internet" in the cases about linked pictures (TC-10, TC-12).

### Test data

- The repo's test pack, `fixtures/test-pack/content.xml`: round 1 "Basics" with the themes Content, Answers and Numbers; the picture `point.jpg` used by one question.
- A new pack from "New": 4 rounds, 97 questions, all empty. The counter "Filled questions / all questions" reads "0/97".
- Small packs built by the test itself for one case each: one with a linked picture and a WAV sound, one with a 2000 x 1200 photo saved as a large PNG, one with 20 video files, one with a long question above four picture options.

### Conventions

- Button names are the visible English labels; test code takes them from `en.json`. Labels and file names that contain a long dash in the app are written here with a plain hyphen: "Options A-D", "song - 1.wav".
- "The game" means the new-game screen reading a saved pack: it lists the number of questions and says "Nothing wrong with this pack." when every file is found.
- Each case names the e2e test that automates it. These cases are written from the existing suite, so every one is automated.

## Test Scenarios

### 1. Opening, saving and getting work back

#### 1.1. TC-01 A pack is opened, renamed, undone and redone, and saved back

**Priority:** High | **Type:** Positive | **Roles:** Author

**Preconditions:** The test pack is the file on disk.

**Steps:**
  1. Author opens "Pack editor", sees "Open or create a pack", clicks "Open", then the pack's "Properties".
    - expect: The "Pack name" field shows the pack's name; round "Basics" is listed.
  2. Author types "Renamed pack" in "Pack name" and presses Enter.
    - expect: The pack's tab reads "Renamed pack" and the "Unsaved changes" mark is shown.
  3. Author presses Ctrl+Z.
    - expect: "Pack name" is back to the original and the "Unsaved changes" mark is gone.
  4. Author presses Ctrl+Shift+Z.
    - expect: "Pack name" reads "Renamed pack" again.
  5. Author clicks "Save".
    - expect: The "Unsaved changes" mark is gone and the pack was written to the disk exactly once.

**Automated by:** `editor.spec.ts` - the pack editor - opens a pack, renames it, undoes and redoes, and saves it back.

#### 1.2. TC-02 Unsaved changes come back after the page is gone

**Priority:** High | **Type:** Positive | **Roles:** Author

**Preconditions:** The test pack is open in the editor.

**Steps:**
  1. Author renames the pack to "Unsaved" and presses Enter, without saving.
    - expect: The editor keeps a draft in the browser's private storage.
  2. The page is closed without saving or being asked anything, as in a crash. Author opens the app in a new page and opens "Pack editor".
    - expect: The editor offers to restore the work.
  3. Author clicks "Restore" and opens the pack's "Properties".
    - expect: "Pack name" reads "Unsaved" and the "Unsaved changes" mark is shown.

**Automated by:** `editor.spec.ts` - the pack editor - brings back unsaved changes after the page is gone.

#### 1.3. TC-03 Closing a changed pack asks with three buttons on one line, inside the dialog

**Priority:** Low | **Type:** Positive (layout) | **Roles:** Author

**Preconditions:** A new pack is open ("New").

**Steps:**
  1. Author clicks "Close “New pack”".
    - expect: A dialog asks what to do, with "Don't save", "Cancel" and "Save".
    - expect: The three buttons sit on one line, and each is fully inside the dialog's box.

**Automated by:** `editor.spec.ts` - closing a changed pack asks with three buttons on one line, inside the dialog.

### 2. Building a pack

#### 2.1. TC-04 A new pack is built, saved, and read by the game

**Priority:** High | **Type:** Positive | **Roles:** Author

**Preconditions:** The editor is open with nothing loaded.

**Steps:**
  1. Author clicks "New".
    - expect: The counter reads "0/97".
  2. Author clicks the first "Delete", which removes the first round (30 questions).
    - expect: The counter reads "0/67".
  3. Author presses Ctrl+Z, then Ctrl+Shift+Z.
    - expect: The counter reads "0/97" after the undo and "0/67" after the redo.
  4. Author clicks the first "Add question".
    - expect: The counter reads "0/68".
  5. Author opens the pack's "Properties", names it "My pack" and clicks "Save".
    - expect: The "Unsaved changes" mark is gone.
  6. Author goes to "New game" and gives it the saved pack.
    - expect: The new-game screen reads "68 questions" and shows "My pack".

**Automated by:** `editor.spec.ts` - a new pack is built, saved, and read by the game.

#### 2.2. TC-05 In tiles, «+» adds a question, the panel edits and deletes, and rounds and themes are added

**Priority:** High | **Type:** Positive | **Roles:** Author

**Preconditions:** The editor is open with nothing loaded.

**Steps:**
  1. Author clicks "New".
    - expect: The editor opens in the tiles view ("Tiles" is pressed).
  2. Author clicks the first theme's "Add question".
    - expect: The counter reads "0/98".
  3. Author clicks the new tile "600".
    - expect: The side panel shows the question with "Price" 600.
  4. Author clicks "Delete" in the panel.
    - expect: The counter reads "0/97" and the panel says "Pick a question on the board".
  5. Author clicks "Add theme", then "Add round", then the new tile "Round 5".
    - expect: The panel shows "Round name" with "Round 5".

**Automated by:** `editor.spec.ts` - tiles come first: «+» adds, the panel edits and deletes.

#### 2.3. TC-06 The prices form starts from the round: 200 by 200 in the second

**Priority:** Low | **Type:** Positive | **Roles:** Author

**Preconditions:** A new pack is open.

**Steps:**
  1. Author clicks the first "(untitled)" theme of "Round 2".
    - expect: The prices form shows "First" 200 and "Step" 200.

**Automated by:** `editor.spec.ts` - the prices form starts from the round: 200 by 200 in the second.

#### 2.4. TC-07 A theme's own question asks a question that has only a picture

**Priority:** Medium | **Type:** Positive | **Roles:** Author

**Preconditions:** A new pack is open.

**Steps:**
  1. Author clicks the first "(untitled)" theme, types "Who is in the photo?" in "Theme question" and presses Enter.
  2. Author clicks the tile "100", clicks "Picture", "From disk…" and chooses `circle.jpg`.
  3. Author opens the "Brief" tab of the question.
    - expect: The panel shows "Who is in the photo?" marked "from the theme".
  4. Author clicks "As players will see it".
    - expect: The "Preview" shows "Who is in the photo?".

**Automated by:** `editor.spec.ts` - a theme's question asks a question that has only a picture.

### 3. Pictures, options and links

#### 3.1. TC-08 A question is built with a picture and options A to D, and the game finds every file

**Priority:** High | **Type:** Positive | **Roles:** Author

**Preconditions:** A new pack is open in the tree view.

**Steps:**
  1. Author expands the first round and opens the first question's "Properties". Author types "What is in the picture?" in "Text".
  2. Author clicks "Picture", "From disk…" and chooses `circle.jpg`.
    - expect: The picture `circle.jpg` shows in the question.
  3. Author sets "How it is answered" to "Options A-D", fills A "Circle", B "Square", C "Triangle", D "Star", and sets "Right option" to A.
  4. Author clicks "Save", then gives the saved pack to "New game".
    - expect: The new-game screen reads "97 questions" and "Nothing wrong with this pack.": the picture was saved inside the pack.

**Automated by:** `editor.spec.ts` - a question is built with a picture and A-D options, and the game finds every file.

#### 3.2. TC-09 A picture in the short card keeps its shape and opens full screen

**Priority:** Low | **Type:** Positive (layout) | **Roles:** Author

**Preconditions:** A new pack is open.

**Steps:**
  1. Author clicks the tile "100" and adds `option-a.jpg` (800 x 500) with "Picture", "From disk…".
  2. Author opens the "Brief" tab.
    - expect: The picture keeps its 8:5 shape (within 2%).
  3. Author clicks "Open “option-a.jpg” full screen".
    - expect: A full-screen dialog named "option-a.jpg" opens; Escape closes it.

**Automated by:** `editor.spec.ts` - a picture in the short card keeps its shape and opens full screen.

#### 3.3. TC-10 A linked picture shows in the short card, marked as a link

**Priority:** Medium | **Type:** Positive | **Roles:** Author

**Preconditions:** The file on disk is a pack whose question 100 shows a picture by its web address.

**Steps:**
  1. Author opens the pack and clicks "Later" when the editor offers to normalize it.
  2. Author switches to "Tiles" and clicks the tile "100".
    - expect: The card reads "Link: <the address>".
    - expect: The picture is shown, loaded from that address.

**Automated by:** `editor.spec.ts` - a linked picture shows in the short card, marked as a link.

#### 3.4. TC-11 The pack's files list scrolls, keeps its rows whole and stays on screen

**Priority:** Low | **Type:** Positive (layout) | **Roles:** Author

**Preconditions:** The file on disk is a pack with 20 video files and one question.

**Steps:**
  1. Author opens the pack, switches to "Tiles", clicks the tile "100" and clicks "Video".
    - expect: A list of the pack's 20 videos opens; each row is taller than 30 pixels and the list ends inside the window.
  2. Author scrolls to the last video and clicks it.
    - expect: The last row comes fully into view; choosing it closes the list.

**Automated by:** `editor.spec.ts` - the pack's files list scrolls, keeps its rows whole and stays on screen.

### 4. Normalizing a pack

#### 4.1. TC-12 A pack with a link and a WAV is normalized, and the game finds every file

**Priority:** High | **Type:** Positive | **Roles:** Author

**Preconditions:** `ffmpeg` is installed. The file on disk is a pack of two questions: one with a picture linked from the web, one with a WAV sound.

**Steps:**
  1. Author opens the pack.
    - expect: The editor offers to normalize it and lists "links to the internet: 1 - they become files in the pack".
  2. Author clicks "Normalize", then "Close".
    - expect: The warnings read "No warnings".
  3. Author clicks "Save" and gives the saved pack to "New game".
    - expect: The new-game screen reads "2 questions" and "Nothing wrong with this pack.", with the web server already closed: the picture is now a file in the pack.

**Automated by:** `editor.spec.ts` - a pack with a link and a WAV is normalized, and the game finds every file.

#### 4.2. TC-13 A photo saved as a big PNG is normalized into a JPEG under the limit

**Priority:** Medium | **Type:** Positive | **Roles:** Author

**Preconditions:** `ffmpeg` is installed. The file on disk is a pack whose one question shows a 2000 x 1200 photo saved as a PNG of about 6 MB.

**Steps:**
  1. Author opens the pack.
    - expect: The editor lists "oversized pictures: 1 - they will be scaled down".
  2. Author clicks "Normalize", then "Close".
    - expect: "No warnings".
  3. Author clicks "Save".
    - expect: The saved pack holds `Images/shot.jpg` and no longer `Images/shot.png`.
  4. Author gives the saved pack to "New game".
    - expect: "Nothing wrong with this pack.": the question points at the new JPEG.

**Automated by:** `editor.spec.ts` - a photo saved as a big PNG is normalized into a JPEG under the limit.

### 5. Copying and moving

#### 5.1. TC-14 A question with a picture is copied into another pack, picture and all

**Priority:** High | **Type:** Positive | **Roles:** Author

**Preconditions:** The test pack is open in one tab and a new pack ("New pack") in a second.

**Steps:**
  1. In the test pack's tab, Author searches "point.jpg" in "Search the pack" to select the question that uses it, and presses Ctrl+C.
  2. Author goes to the new pack's tab, selects a theme and presses Ctrl+V.
    - expect: The counter reads "1/98".
  3. Author saves and gives the pack to "New game".
    - expect: "98 questions" and "Nothing wrong with this pack.": the picture came along with the question.

**Automated by:** `editor.spec.ts` - across packs - a question with a picture is copied into another pack, picture and all.

#### 5.2. TC-15 In the tree, a question dragged onto another pack's tab moves there

**Priority:** Medium | **Type:** Positive | **Roles:** Author

**Preconditions:** As TC-14.

**Steps:**
  1. In the test pack's tab, Author selects the question with `point.jpg` and drags its row onto the new pack's tab, then onto a theme there.
    - expect: The new pack's counter reads "1/98".
  2. Author goes back to the test pack's tab.
    - expect: Its counter has changed: the question was moved, not copied.

**Automated by:** `editor.spec.ts` - across packs - a question dragged onto another pack's tab moves there.

#### 5.3. TC-16 In tiles, a question dragged onto another pack's tab lands where it is dropped

**Priority:** Medium | **Type:** Positive | **Roles:** Author

**Preconditions:** As TC-14, in the tiles view.

**Steps:**
  1. In the test pack's tab, Author drags the first tile "100" onto the new pack's tab and drops it on that pack's first tile "300".
    - expect: The new pack's counter reads "1/98".
  2. Author goes back to the test pack's tab.
    - expect: Its counter has changed.

**Automated by:** `editor.spec.ts` - in tiles, a question dragged onto another pack's tab lands where it is dropped.

#### 5.4. TC-17 A pack's tab drags to another place along the row

**Priority:** Low | **Type:** Positive | **Roles:** Author

**Preconditions:** As TC-14; "New pack" is the second tab.

**Steps:**
  1. Author drags the "New pack" tab onto the first tab.
    - expect: "New pack" is now the first tab and the test pack the second.

**Automated by:** `editor.spec.ts` - a pack's tab drags to another place along the row.

#### 5.5. TC-18 In tiles, a question dropped on another theme moves to its end, one undo away

**Priority:** Medium | **Type:** Positive | **Roles:** Author

**Preconditions:** A new pack is open in tiles.

**Steps:**
  1. Author drags the first theme's "100" onto the third theme's row.
    - expect: The first theme has no "100"; the third has two, and the moved one, last in the row, is selected.
  2. Author presses Ctrl+Z.
    - expect: Each theme has one "100" again.

**Automated by:** `editor.spec.ts` - moving inside one pack - in tiles, a question dropped on another theme moves to its end, one undo away.

#### 5.6. TC-19 In the tree, a question dropped on another theme moves there

**Priority:** Medium | **Type:** Positive | **Roles:** Author

**Preconditions:** A new pack is open in the tree with the first round expanded.

**Steps:**
  1. Author drags the first question's row onto the second theme's row.
    - expect: The moved question is selected and its "Price" reads 100.

**Automated by:** `editor.spec.ts` - moving inside one pack - in the tree, a question dropped on another theme moves there.

### 6. Views, checks and fixes

#### 6.1. TC-20 In tiles, a round folds and stays folded across tabs; the selection's round is marked

**Priority:** Low | **Type:** Positive | **Roles:** Author

**Preconditions:** The test pack and a new pack are open, the new pack's tab active, in tiles.

**Steps:**
  1. Author clicks the first "Collapse", then the first tile "200" still shown.
    - expect: Round 1 is folded and reads "Themes: 6 · questions: 30".
    - expect: The round holding the selection, "Round 2", is marked.
  2. Author switches to the other tab and back.
    - expect: Round 1 is still folded.
  3. Author clicks "Expand".
    - expect: The folded summary is gone.

**Automated by:** `editor.spec.ts` - in tiles, a round folds and stays folded across tabs; the selection's round is marked.

#### 6.2. TC-21 The tiles view opens a question from its tile

**Priority:** Medium | **Type:** Positive | **Roles:** Author

**Preconditions:** A new pack is open.

**Steps:**
  1. Author clicks "Tiles".
    - expect: The panel says "Pick a question on the board".
  2. Author clicks the first tile "300".
    - expect: The panel shows the question with "Price" 300.

**Automated by:** `editor.spec.ts` - the tiles view opens a question from its tile.

#### 6.3. TC-22 A question opens at a glance; an empty one opens in full

**Priority:** Medium | **Type:** Positive | **Roles:** Author

**Preconditions:** A new pack is open in tiles.

**Steps:**
  1. Author clicks the tile "100".
    - expect: The empty question opens on the "Full" tab.
  2. Author fills "Text" "The capital of France?", "Right answers" "Paris", "Wrong answers (not to accept)" "Lyon" and "Note for the host" "Accept «Paname» too".
  3. Author clicks the tile "200", then "100" again.
    - expect: The filled question opens on the "Brief" tab, showing all four texts, with no "Price" field.
  4. Author clicks "Full".
    - expect: "Price" reads 100.

**Automated by:** `editor.spec.ts` - a question opens at a glance; an empty one opens in full.

#### 6.4. TC-23 The side panel lists the pack's pictures and how often each is used

**Priority:** Low | **Type:** Positive | **Roles:** Author

**Preconditions:** The test pack is open.

**Steps:**
  1. Author clicks "Side panel".
    - expect: `point.jpg` is listed with "used: 1".

**Automated by:** `editor.spec.ts` - the side panel lists the pack's pictures and how often each is used.

#### 6.5. TC-24 A warning jumps to its question

**Priority:** Medium | **Type:** Positive | **Roles:** Author

**Preconditions:** A new pack is open (every question empty).

**Steps:**
  1. Author clicks "Warnings: N", then the first "The question asks nothing".
    - expect: That question is selected: its "Price" field shows and the selected row reads 100.

**Automated by:** `editor.spec.ts` - a warning jumps to its question.

#### 6.6. TC-25 The typography fix makes dots an ellipsis and quotes «», one undo away

**Priority:** Low | **Type:** Positive | **Roles:** Author

**Preconditions:** A new pack is open in the tree; the first question's properties are open.

**Steps:**
  1. Author types `He said "wait..."` in "Text" and leaves the field.
  2. Author clicks "Actions", then "Fix typography".
    - expect: "Text" reads `He said «wait…»`.
  3. Author presses Ctrl+Z.
    - expect: "Text" reads `He said "wait..."` again.

**Automated by:** `editor.spec.ts` - the typography fix makes dots an ellipsis and quotes «», one undo away.

### 7. Preview

#### 7.1. TC-26 The preview steps through a question as players see it

**Priority:** High | **Type:** Positive | **Roles:** Author

**Preconditions:** A new pack is open; the first question has the text "What is in the picture?", the picture `circle.jpg` and the right answer "Circle".

**Steps:**
  1. Author clicks "As players will see it".
    - expect: The "Preview" dialog shows "What is in the picture?".
  2. Author clicks "Next".
    - expect: The picture is shown with "View image full-size".
  3. Author clicks "Next".
    - expect: The players' "Buzz in!" is shown, disabled.
  4. Author clicks "Next".
    - expect: The answer "Circle" is shown and "Next" is disabled: the question is over.
  5. Author clicks "Close".
    - expect: The preview closes.

**Automated by:** `editor.spec.ts` - the preview steps through a question as players see it.

#### 7.2. TC-27 The question above picture options is never cut off in the preview

**Priority:** Medium | **Type:** Positive (layout) | **Roles:** Author

**Preconditions:** The window is 1280 x 640. The file on disk is a pack with one long question ("Which of these people once rode a bicycle across three countries for a bet, ...") above four picture options.

**Steps:**
  1. Author opens the question's preview and clicks "Next" until option D shows.
    - expect: Option D is shown, and the whole question text fits in view when scrolled to.

**Automated by:** `editor.spec.ts` - the question above picture options is never cut off in the preview.

### 8. From the editor into the game

#### 8.1. TC-28 A theme marked to be played in order opens one question at a time in the game

**Priority:** High | **Type:** Positive | **Roles:** Author, DesktopHost, DesktopPlayer, PhonePlayer, DesktopWatcher

**Preconditions:** The test pack is open in the editor.

**Steps:**
  1. Author selects the theme "Content", switches on "Questions in order" and saves.
    - expect: The theme carries the "Questions in order" mark; "Unsaved changes" is gone.
  2. The saved pack is played: the table is seated with it and the game started, DesktopPlayer to pick.
    - expect: On DesktopPlayer's board, Content 200 is disabled; Answers 200 is not.
  3. DesktopHost clicks "Tools", "Edit the board", takes off Content 100 and clicks "Done".
    - expect: Content 200 is no longer disabled.
  4. DesktopPlayer clicks Content 200.
    - expect: The question opens: DesktopHost has "Next".

**Automated by:** `editor.spec.ts` - a theme marked to be played in order opens one question at a time in the game.

### 9. Layouts

#### 9.1. TC-29 A phone gets no editor on the menu

**Priority:** Medium | **Type:** Negative | **Roles:** Player (phone)

**Preconditions:** None.

**Steps:**
  1. Player opens the app's main menu on the phone.
    - expect: "New game" is there; "Pack editor" is not.

**Automated by:** `editor.spec.ts` - a phone gets no editor on the menu.

### 10. Media editor

#### 10.1. TC-30 The media editor cuts a song into two parts, each saved to the disk, with no pack open

**Priority:** Medium | **Type:** Positive | **Roles:** Author

**Preconditions:** A 3-second song `song.wav` is on the disk. No pack is open.

**Steps:**
  1. Author opens "Pack editor", then "Media editor", clicks "Choose a sound or a video" and picks the song.
  2. Author clicks "Add a part" twice and sets the second part's "From" to 1.5.
  3. Author clicks "Save to disk (2)".
    - expect: The screen says "Saved: song - 1.wav" and "Saved: song - 2.wav".
    - expect: Two files were downloaded, in that order.

**Automated by:** `mediaEditor.spec.ts` - the media editor cuts a song from the disk into two parts, each saved to the disk, with no pack open.

## Automation coverage

| Case | Covered by | Status |
|---|---|---|
| TC-01 to TC-29 | `editor.spec.ts`, one test each, named in each case | Covered |
| TC-12, TC-13 | `editor.spec.ts`; skipped on a machine without `ffmpeg` | Covered |
| TC-30 | `mediaEditor.spec.ts` | Covered |
