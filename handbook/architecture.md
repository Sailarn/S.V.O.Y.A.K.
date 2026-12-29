# How S.V.O.Y.A.K. works

For anyone changing the code. What the parts are, how a game moves through them, and why
they are built the way they are. Running it in public is in [`operations.md`](operations.md).

## The shape

```
 every screen in a game                            the owner
 ┌──────────────────────────┐                      ┌───────────┐
 │ packages/client (PWA)    │                      │ /admin    │
 └──────┬─────────▲─────────┘                      └─────┬─────┘
   HTTP │ (packs,  │ WebSocket /ws                        │ HTTP /api/admin
  media,│ rooms)   │ (every move, every update)           │
 ┌──────▼─────────┴──────────────────────────────────────▼──────┐
 │ packages/server - one Node process                           │
 │  rooms in memory ── written to disk on every change          │
 │  packs on disk (.siq zips) ── media streamed out of them     │
 │  history in SQLite ── minutes, games, devices, places        │
 └──────────────────────────────────────────────────────────────┘
```

Everything a client and the server say to each other is defined once, in
`packages/protocol`, as zod schemas with their TypeScript types. Both sides import it; the
server validates every incoming message against it before anything reads it.

## Rooms

A room is one object (`RoomRecord`, `server/src/rooms/room.ts`): its settings, the people in
it, the scores, the feed, and - once the host starts - the game (`GameRecord`). It lives in
a map in memory (`rooms/store.ts`) and is the only state a game has.

- **One change at a time.** Node runs one message at a time, so a room never sees two moves
  interleaved: a move reads the room, changes it, and is done before the next one starts.
  There are no locks because there is nothing to lock.
- **Saved after every change**, as a JSON file of its own, written beside the old one and
  moved over it, so a crash never leaves half a file (`rooms/roomFiles.ts`). A disk that
  refuses the write (full, read-only) never stops a game: it plays on from memory and the
  error shows on the stats page.
- **A removed room is gone for good.** The host closing it, the owner, or a day with nobody
  in it removes it; a timer it still had running (a clock, a show card, the automatic game)
  is cleared, and one that fires anyway changes nothing - the room is neither saved again
  nor told (`store.ts`: `onRoomRemoved`, `isRemoved`).
- **A restart costs nobody their game.** On a clean shutdown every running game is paused
  and saved; after a crash, a game is paused as of its last save. Everyone's place is held
  while their screen reconnects, and the host resumes. A download still on its way holds the
  shutdown up for two seconds at most (`server.ts`: `DOWNLOADS_GRACE_MS`).
- **A saved room that cannot be read back costs nobody else theirs.** It is reported and set
  aside as `<room>.json.bad`, the rest are read, and the file goes after a room's day
  (`rooms/roomFiles.ts`). A room is drawn once before it is taken back, so one that would break
  the list of games never gets in.
- **A server that hangs is ended, and started again** (`monitoring/freeze/`): a thread of its
  own watches for the main one to go silent for `SVOYAK_FREEZE_LIMIT_SECONDS`, writes down where
  it hung, and ends the process; Docker starts it again, and the next start reports the note.
- **People are members, not connections.** A member has a token kept by their browser; a
  screen that drops and comes back with it gets its own seat, name and score back. A dropped
  player stays on their seat for a while (`SVOYAK_SEAT_HOLD_SECONDS`), and a game with the
  automatic pause on pauses for them after a grace period (`SVOYAK_AWAY_GRACE_SECONDS`) -
  counted from the resume when they dropped during a pause, and once per absence.
- **The seat keeps the score and the statistics, not the person** (`rooms/seatChoice.ts`).
  Somebody joining gets the seat this device sat in last, then the one under their name, then
  one nobody has had, then the one left longest ago, and only then one whose player is merely
  away. A seat somebody left keeps their card, greyed, until it is taken; only the host sending
  a player out empties it.
- **An absence is one line** (`rooms/live/absence.ts`): nothing under five seconds, then a
  line that turns into "was away 2:41" when they are back.
- **Away during a question** (`rooms/live/autoPass.ts`, `rooms/game/awayRule.ts`): a seated
  player dropped or in another app for longer than `SVOYAK_PASS_GRACE_SECONDS` is passed
  for good once halfway through the question's time to buzz (`thinkDeadline`, which moves
  with every pause); back before that, their button is locked for the false-start time and
  marked `backUntil`, so their phone says it is a return, not a false start. Not while the
  game is paused, nor on a module's question. Coming back goes through the room's commit,
  so the rule meets a returning phone at once.
- **Roles:** one host, the seats (2-10 players), any number of watchers. A role is the
  person's choice, not the device's: a laptop, a phone or a TV can hold any of them. The
  host role is free the moment its holder is gone, as in SIGame.

## A move, start to finish

1. A player's screen sends a message on its WebSocket, e.g. `{ t: 'buzz', at: … }`.
2. `server.ts` takes it off the socket - past the connection's rate limit - and parses it
   with the protocol's schema. Anything that does not parse is dropped unread.
3. `rooms/live/dispatch.ts` looks the type up in a table of handlers, one per message type
   (`rooms/live/*.ts`). The handler finds who sent it (`session.ts`: socket → room and
   member) and checks they may: the right role, their turn, the game not paused.
4. The handler calls the game's own rules in `rooms/game/*.ts` - plain functions over the
   `GameRecord` that decide what the move does: arm the buzzers, settle a race, judge an
   answer, move to the next step, end the round.
5. `commit(room)` saves the room and broadcasts it: every member gets the room as they may
   see it (`roomView.ts`, `game/privacy.ts` - a seat's private answer only to that seat and
   the host), and only the feed lines that are new. A screen that already holds the room
   gets a patch against the view it has, not the whole room (`protocol/viewPatch.ts`).

`rooms/game` knows nothing of sockets; `rooms/live` knows nothing of the rules beyond
calling them. Most tests exercise one or the other: the rules as functions, the live layer
through a real server and real sockets (`rooms/live/harness.ts`).

## Time and fairness

- **Every clock that matters is the server's.** Deadlines (the answer clock, the picker's
  clock, a show card's end) are server timestamps in the room; each screen draws them
  against its estimate of the server's clock.
- **That estimate** comes from bursts of ping round trips: the quickest of each burst is
  taken as the truest, repeated for the life of the connection (`client/src/net/clockSync.ts`).
- **A buzz carries the screen's own estimate of when it was pressed.** The server clamps it
  to what is possible - never before the buzzers opened, never after it arrived - and
  collects buzzes over a short window before naming the winner, so a player on a slower
  network is not beaten by one on a faster network for pressing later. SIGame's random mode
  (anyone within the window, drawn at random) is a room rule.
- **A pause stops every clock.** Paused time is not counted against anyone, and the moves a
  pause holds back are refused until it ends.
- **A question read out** (SIGame's «read the question» rule) is a server clock too: the
  reading ends when the text's length at the room's reading speed has passed, the screens
  draw the text that far, and the buzzers open by themselves then (`rooms/live/readingClock.ts`).

## Packs and media

- **A pack is uploaded once** (`POST /api/packs`) and kept under its SHA-256, so the same
  file uploaded twice is one pack. It is read with `packages/siq` into the board, the
  questions and their content; older formats go through a legacy layer.
- **Media is served straight out of the `.siq` zip** (`packs/serve.ts`), with the open zip's
  index and the parsed pack cached for the packs in use. A download cut off lets go of the
  archive like a finished one. A file over 50 MB is never served:
  the game leaves it out, and the host is told when the pack is uploaded.
- **No screen is given the pack.** Its questions and answers (`GET /api/packs/<id>`) open only
  with the key the server gave the browser that uploaded it (`packs/packKey.ts`), for the
  host's pack view. Every other screen asks the room for a round's file list
  (`GET /api/rooms/<id>/media/<round>`, `rooms/roundMedia.ts`): the files of the questions
  still to play, shuffled, with no words and no cells. An answer's own pictures and clips are
  not on it: they load when the answer is revealed, so no preloaded file gives an answer away.
- **Each round's media is preloaded** from that list on every screen as the round starts
  (`client/src/lib/preloadRound.ts`), and every screen reports how far it has got, so the
  host sees who is ready. A question's clips then play from the browser's cache. What a dropped
  network cut off is waited for and asked again, for as long as the game's own connection is
  away (`client/src/net/throughDrops.ts`); a file the server does not have is asked for once.
- **Playback is shared.** The host's screen drives one playback per clip (play, pause, seek);
  every screen follows it and corrects itself when it drifts (`client/src/lib/media/useQuestionMedia.ts`). Each
  device keeps its own volume.
- **Links in a pack** (media on the web) are fetched by the server on request
  (`packs/fetchExternal.ts`), so the pack editor can turn them into files. They reach only
  the open internet - never the server's own machine or its network, unless
  `SVOYAK_LINKS_PRIVATE=allow` - a few at a time, each up to the size limit of one file in a pack (50 MB). For the
  editor (`media/routes.ts`) only pictures, sound and video come through, streamed rather
  than held, a few at a time per address, within hourly and daily allowances; its ffmpeg
  converts one file at a time at the lowest priority.
- **A pack's bytes are a stranger's.** Its files, and a fetched link's, are served with a
  sandboxing content policy and `nosniff` (`packs/serve.ts`): an `.html` or `.svg` opened
  directly can't run as the game. The game's own pages can't be framed by another site.

## The client

- **React 19 with zustand stores** (`client/src/state`): the room as the server last said
  it (`room.ts`, kept in step by `roomSync.ts`), the connection, the device's account
  (name and picture, no sign-in), settings, sounds.
- **Two layouts, not breakpoints.** A screen is drawn for a desk or for a phone, chosen at
  its root by one width check (`lib/useLayout.ts`); a TV gets the desk layout like any wide
  screen.
- **Every string goes through i18next**, in Ukrainian, Russian and English at once. A
  string missing from any of them fails a test. Each language is a file of its own
  (`i18n/index.ts`): the page waits only for the one in use, and the others load once the app is
  up, so choosing one is instant. A small script the build puts in the page's head
  (`build/languagePreload.ts`) starts that file beside the app; without it the words would wait
  for the app to load first. The server never sends sentences: the feed
  carries events and names, and each screen writes them in its own language.
- **«About» and «How to play»** are pages laid out as data (`screens/about/pages.ts`) with
  their words in the locales: the game, its origin, the server's terms, the licence (with a link
  to the repository and the DB-IP credit its data asks for); and the players' guide.
- **Keys on a computer:** a button can carry a `shortcut` action (`lib/shortcuts.ts`) - buzz,
  pass, next, right, wrong, pause - held while it is on screen and enabled. Each action's
  keys are the device's own (`state/keys.ts`, Settings → Keys on the desk layout), by the
  key's place on the keyboard. A key two buttons hold at once does nothing.
- **Rules presets are a file of the host's own** (`lib/rulesPresetFile.ts`): the players
  and every rule but the sounds as JSON. Reading checks each rule against its own schema
  field and leaves out, and counts, whatever it doesn't take; loaded rules go over the
  defaults. The browser keeps each preset saved or loaded as its file's text
  (`state/rulePresets.ts`), listed under the rules.
- **Installable as a PWA** from its web manifest. A **service worker** (`src/sw.ts`, built as
  its own bundle into `sw.js`) keeps the app's files on the device - the page asked of the
  server first, the kept one used when the server is slow or away - and the round's media the
  preload kept (`lib/offline/`), played from there a byte range at a time. One pack's media is
  kept at a time. API, socket and admin requests pass straight through.
- **The first screen loads only what it needs:** the game, the pack inspector and the
  editor are separate parts (`lib/lazyScreen.ts`); the first two are preloaded once the app
  is up, the editor when opened. A page left on an old build reloads once onto the new one.
- **A page that breaks says so** (`components/ErrorBoundary.tsx`, `screens/CrashScreen.tsx`):
  React takes a broken screen off the page whole, so in its place stand the error, a button that
  reloads the page - back to the same seat - and one to the menu. The error goes to Sentry.
- **Sounds are the device's own.** None ship with the game; a host adds sounds for each
  moment, kept in the browser (IndexedDB), and exports or imports them as one zip.

## The pack editor

An editor laid out like SIGame's SIQuester, in Chrome on a computer. It opens `.siq` files
from disk (File System Access API), keeps a working copy in the browser's private file
system while it edits, checks the pack, normalizes its media (links into files, formats
every device plays - the server's ffmpeg when there is one), previews a question as the
game will show it, and saves back a file SIGame still opens. That preview
(`screens/editor/preview/`) is a table of three made-up players in the browser, seen as the
host or as a player: it runs the server's own rules (`rooms/game`, which the server package
exports for it) and draws the game's own stage, so it cannot drift from a real game. Every
screen waits for «Next»; only how the players did is drawn at random. A module cell has the module test's
table instead. Its media editor
(`screens/mediaEditor/`) takes a sound or a video from the disk, with no pack involved, cuts it
into parts, mutes it, takes a video's sound out and crops it, and hands each part back as a
download; the work is done on the server's ffmpeg (`media/editPlan.ts`): a copy where nothing else is asked,
re-encoding only what a crop or a muted stretch needs, under the converter's one-at-a-time
turn.

## Modules and their sandbox

A module is a small web page (`module.json`, `index.html`, `play.js`, its styles and
assets, 10 MB at most) that plays one cell of a pack in a way the game itself doesn't: a
"guess the song", a timed quick-fire set. A pack carries its modules beside its questions
(`modules/<id>@<version>/` in a `.svo`), so a game needs nothing from outside to play one.
The official modules live in repositories of their own; the game's tests play fixture modules
of its own (`packages/e2e/fixtures/`), one of them built to try every way out of its frame.

- **The manifest is checked before anything runs** (`checkManifest` in `packages/protocol`):
  id, version, names and forms in all three languages, who plays, and the most a seat may win
  or lose, as a multiple of the cell's price.
- **The host's copy is the brain.** It alone has the cell's content, keeps the module's
  state and decides. What it decides goes to the server (`rooms/live/module.ts`), which keeps
  it with the room, so a reloaded host picks up where it was, and carries each screen the view
  the brain chose for it. Every other screen only draws what it is shown.
- **Everything anybody touches is the game's own.** The answer field, "Pass" (on this step),
  "Pass the whole question", the buzzer and the host's verdict are the game's controls, which
  the module switches on; the server checks each use before the brain hears of it. A cell that
  offers the whole pass puts the buzzer on a row of its own, both passes under it. Timers and the buzzer run on the server.
- **A result is a proposal.** When the module finishes, its scores come up for the host to
  accept or decline (`rooms/live/moduleResult.ts`), capped by the manifest. The host can end a
  module at any time; it then has three seconds to finish. Accepted, each player's points
  become a line of their own in the feed (`rooms/moduleScores.ts`), counted in the statistics
  as won or lost, and as an answer right or wrong only once the host marks the line so. A
  module cell writes no «nobody scored» line.
- **Every score change is a line the host can change.** A question that comes up writes its
  heading in the feed (`rooms/questionLines.ts`); each verdict and each module's points carry
  that heading's id, and the Scores tab gathers them under it. One message, `change_score`,
  changes any of them, or a total the host typed over (`rooms/scoreLines.ts`): only that seat's
  score moves, by the difference, and the statistics follow. Score lines are kept all game
  long, outside the feed's hundred; a removed seat or a restart closes them.
- **A question that is over can be looked at again.** A heading remembers its cell. Anyone may
  ask for it (`open_finished`), and the server answers that screen alone with the question, its
  answer and media, read from the pack (`rooms/finishedQuestion.ts`). It refuses while the
  question is open, and once its cell is back on the board or the game has started over. For a
  module's cell the answer is the module's own recap, handed in with its result (`finish`'s
  `recap`: lines of text, each with an answer, a picture or a sound if it likes) and kept with
  the game; one that hands in none shows its points only.
- **Cutting somebody off is held.** The client's `HoldButton` asks for one second
  (`useHold.ts`) wherever a press ends something for a player still in it, the host's «Next»
  included (`HeldNext.tsx`); the server treats it as any other message. Skipping a slow stake or
  bid is `rooms/game/skipWaiting.ts`. A bid or a stake with a single amount to choose is
  made for the player (`rooms/game/forcedMoves.ts`).
- **The sandbox.** Each screen runs the module in an `<iframe sandbox="allow-scripts">`: an
  origin of its own, no access to the game's page, storage or cookies. The game writes the
  frame's page itself (`lib/modules/frameDocument.ts`), its own lines first so nothing the
  module writes can undo them: a content policy under which no request leaves the frame (media
  come in as `blob:` and `data:`), WebRTC and `sendBeacon` switched off, then the bridge, the
  only way to talk to the game (`postMessage`, every message checked against
  `packages/protocol`). The module's scripts and styles are put inline from its own files.
- **A module that hangs is switched off.** The game asks the frame every two seconds whether
  it still runs; six seconds without an answer and it is stopped (`lib/modules/frameWatch.ts`).
  Where the frame shares the page's thread (Safari, most phones), a hang takes the page with
  it; after the reload, a mark kept for the tab stops the same module from starting straight
  back into it.
- **Making one.** The pack editor's "Module test" runs a folder on a table of pretend players,
  and "Make a module" copies a prompt with the whole API for any AI chat.

## The server's other parts

| Folder | What it does |
|---|---|
| `limits/` | Per-address and total limits on rooms, uploads, sounds, the editor's media helper, connections and messages |
| `control/` | Whether the server takes games (open, no new games, paused), the traffic brake, the budget |
| `metrics/` | The minute history (SQLite), games, devices and places, the month view, SIGame's numbers |
| `geo/` | Country and city of an address, from an on-disk table built from DB-IP |
| `admin/` | The admin's API: sign-in, sessions, the overview, history, games, the switch |
| `diagnostics/` | A per-room log of every screen's connection, round trips and media; every press of the buzzer and the pass button with the button's state, taken or not; every resync and each message a phone could not send; a fingerprint of each phone's copy of the game beside the server's (`inStep`); and every judged tap on a picture with how far off it was, read back per game. Each line names a person by a random id of their own (`playerId`, made when they first join, kept through reconnects and renames, never the token), their browser, and the name they go by at that moment; the game's summary counts a person by that id |
| `monitoring/` | Errors to Sentry, tagged with the release |
| `storage/` | The data folder, and how long rooms and packs are kept |

## Data and privacy

- **No account needed.** A name and a picture live on the device; the server knows them only as
  the room's members.
- **Rooms go a day after their last person leaves**, packs a day after the last room using
  them, diagnostics logs with their room.
- **The history keeps** minutes of the server (90 days), every game's outline (name, pack,
  rounds, players, length, what it cost), connections by device and by place per hour.
  **It never keeps an address.** Addresses are seen while a connection is open, for the
  limits and the admin's live list, and forgotten when it closes.

## Testing

The scope, levels, environments and bug handling are in the
[test plan](qa/test-plan.md). In short:

- **Unit tests** next to their source, in every package (Vitest).
- **The live layer** through a real server on a free port and real WebSockets
  (`rooms/live/harness.ts`).
- **End to end** in `packages/e2e`: Playwright seats a host, players and a watcher in
  separate browser contexts and plays through the real server and the built app. Each is named by
  role and layout (`DesktopHost`, `DesktopPlayer`, `PhonePlayer`, `DesktopWatcher`), and the app runs
  in English: selectors come from the English strings, never test-only markup.
- **Load:** `packages/server/src/testing/loadGame.ts` plays whole games with bots against a
  running server - see [`operations.md`](operations.md) for what it showed.
