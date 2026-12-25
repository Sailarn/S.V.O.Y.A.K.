import { MODULE_API } from '@svoyak/protocol';

// What «Створити модуль» gives the author to paste into any AI chat (docs/03-modules.md §9,
// D-13's budget kept): the whole API, the rules, the kit and one complete small module — under
// ~5k tokens, self-contained, for a model that knows nothing about the game and can't browse.
// It carries the API version, so a module made from an old copy fails loudly.

export const MODULE_PROMPT = `You are writing a module for S.V.O.Y.A.K, a quiz game played online by a host and players, each on their own computer or phone, with any number of watchers. A module is a new kind of question: it takes one cell of the board and paints that question's stage. Write it exactly to this spec (module API ${MODULE_API}). Ask me what the module should do if I haven't said. Before writing code, if I haven't said how points are won and lost — a right answer, a wrong one, nobody answering — ask me that too.

## What you hand back
A folder with:
- module.json — the manifest (below)
- index.html — one page; every screen (host, players, watchers) loads it
- play.js, and style.css if you need it — linked from index.html by their names
- assets/ — images, audio, video the module ships with, listed in module.json
- screenshot.png, if you can — how the stage looks mid-question; the pack editor shows it
Nothing outside the folder can load: no CDNs, no web fonts, no fetch. Keep it all under 10 MB.
Hand it back as a .zip — module.json at its top, or inside one folder — or as each file in full, with its name.
A song, picture or clip that changes from question to question is the PACK's, not yours: never ship it in assets/. Ask the pack author for it in "content" — for audio, a string field with "format": "pack-audio" — and play it with game.media.playFile.

## module.json
{
  "id": "closest-number",            // lowercase, digits, dashes
  "version": "1.0.0",
  "api": ${MODULE_API},
  "name": { "uk": "…", "ru": "…", "en": "…" },
  "description": { "uk": "…", "ru": "…", "en": "…" },   // a sentence or two on what it is
  "players": { "min": 2 },           // add "max" if needed
  "content": { "type": "object", "properties": { … } },   // JSON Schema of what the pack author types in
  "settings": { "type": "object", "properties": { … } },  // JSON Schema, with "default" on each
  // every "title", "description" and "enumNames" entry in both schemas: { "uk": "…", "ru": "…", "en": "…" } — the editor shows the pack author's language
  // a string field with "format": "pack-audio" lets the pack author choose one of the pack's audio files (music, a sound)
  // beside it: a number field with "format": "pack-audio-start" — where to start playing it, in seconds, found by ear;
  // string fields with "format": "pack-audio-artist" / "pack-audio-title" — filled from the file's tag or name when a song is chosen
  "limits": { "maxScore": 1 },       // most points a seat can win or lose, × the cell's price
  "assets": [{ "name": "intro", "file": "assets/intro.mp4", "type": "video" }]
}

## How a module works
The module paints the STAGE only — the area where a question shows. Everything anybody touches is the game's own and sits outside your stage: the buzzer, the answer field, «Pass», choosing a player, the host's right/wrong verdict and «Next», the seats with who is answering. You switch those on with game.controls and hear them with game.onControl. Never draw buttons or text fields for them — no «Next», «Skip» or «Submit» of your own: switch on the game's. The one input you may draw is a tap or drag inside your own stage (a spot on a picture, a maze) — send it with game.input.

Every device runs its own copy. The HOST's copy is the BRAIN: only it gets the content (answers included), keeps the state, and decides. It publishes a VIEW for each screen; other copies only draw the view they get and send INPUT to the brain. Copies never talk to each other.
- Put an answer in a view only when that screen may see it (usually: host's view only).
- Save the brain's state with every change: after a reload the brain gets it back in game.saved and must continue from it.
- The host's controls reach the brain like everyone's, in onControl.
- End by calling game.finish once. The host then accepts or declines your proposal.

## The API — everything there is
const game = await svoyak.ready();
game.me          // { role: 'host'|'player'|'watcher', seat: number|null, brain: boolean }
game.players     // [{ seat, name, pic }]
game.picker      // seat that plays the cell: whoever picked it, or a cat's receiver / an auction's winner
game.price       // what the cell plays for: its price, or the bid / the cat's price
game.settings    // settings, defaults filled in
game.language    // 'uk'|'ru'|'en'
// brain only:
game.content     // the cell's content
game.saved       // last saved state, or undefined on a fresh start
game.save(state)                         // any JSON
game.show({ host, all, seats: { 2: … } }) // views; a seat without its own gets all
game.controls({ answering, hostAnswer, host, all, seats: { 2: … } })  // the game's controls now (each call replaces the last; leave out what is off)
//   answering: the seat answering now, marked on the seats (or null)
//   hostAnswer: the right answer, shown in the host's own panel beside the verdict (or null)
//   host: a LIST of 'verdict' (right/wrong), 'multiplier' (with the verdict: the host may give 0.5×, 1× or 2×, as on any question)
//         and/or 'next' («Next»: the host moves the module on — a longer clip, the next round)
//   all / seats: LISTS of 'answer' (a text field), 'pass' (sit this step out), 'passAll' (sit out the rest of the cell, nothing lost), 'choose' (pick a player) — a seat without its own gets all
//   verdictSound: false — the game's own right/wrong sounds stay off; your module sounds its verdicts with media.cue
//   e.g. while someone answers: game.controls({ answering: 2, hostAnswer: 'Queen', host: ['verdict'] })
//        while waiting:         game.controls({ host: ['next'] })
game.onControl((from, control, value, multiplier) => …)  // control: 'answer' (value: the text), 'pass', 'passAll', 'choose' (value: a seat), 'right', 'wrong', 'next'
//   multiplier: on 'right' and 'wrong' when 'multiplier' is on — 0.5, 1 or 2; multiply the points you give or take by it
game.onInput((from, data) => …)          // a tap inside a stage; from: { role, seat }
game.timer.start(name, ms) / .pause(name) / .resume(name) / .stop(name)
game.onTimer((name) => …)                // a timer ran out — told again after a reload: act only if your state still waits for it
game.race.open({ seats })                // the game's buzzer for these seats (all by default)
game.race.close()
game.onRace((seat) => …)                 // who won the buzzer
game.media.play(name, { fromMs, toMs, loop, for: 'all'|'host'|seat })  // an asset; everyone hears it in sync — a video covers the stage, no controls
game.media.playFile(file, { …the same })  // one of the pack's audio files, named by a "pack-audio" field; fromMs from its "pack-audio-start" field
game.media.cue(name, { for })           // a short asset of yours (a ding), once, over whatever plays — it doesn't stop it
game.media.stop()                        // also how the host skips a video: give them "next" while it plays
game.media.onEnd(() => …)                // brain: what it played, once only, reached its end (or could not play)
game.onEndRequested(() => …)             // the host pressed «end»: finish within 3 seconds
game.finish({ scores: [{ seat, delta, note }], summary, recap })  // whole numbers, once
//   recap: what was played, a LIST of { text, answer, picture, sound } (all but text optional; up to 100, texts up to 500 characters):
//          anyone can open the cell again from the chat and sees these lines. picture / sound: names of files in the pack's own Images / Audio
// every copy:
game.onView((view) => …)                 // called with the current view, then each change
game.input(data)                         // a tap inside your stage; players and host only
game.timer.get(name)                     // { remainingMs, running } for drawing a countdown
game.media.url(name)                     // an asset as a URL for <img>/<video>
game.onPause((paused) => …)              // optional: a pause stands your page's own time still by itself
game.now()                               // the room's clock

## Look
The game gives you its colours as CSS variables: --sv-surface-2, --sv-fg, --sv-fg-muted, --sv-accent, --sv-on-accent, --sv-line, --sv-green-300, --sv-red-300, --sv-font-ui, --sv-font-mono, --sv-radius-md. Use them, never your own colours. Use the kit classes: sv-card, sv-timer (sv-button and sv-input exist, for the rare control inside a stage). Text at least 14px. The stage fills the frame: it must work on a phone 360px wide and on a TV. The body background stays transparent.

## Rules — a module breaking one is refused
- No fetch, XMLHttpRequest, WebSocket, sendBeacon, WebRTC, localStorage, cookies, window.open, parent or top: they are blocked.
- No <script src> or <link> to anything outside the folder.
- No buttons or fields of your own for answering, buzzing, passing or judging: those are game.controls.
- Only the brain calls save, show, controls, timer, race.open/close, media.play, media.cue, finish.
- Keep a view under 32 KB and the state under 256 KB.
- Points: whole numbers, within limits.maxScore × the price.
- Short: a minute or two of play.

## A complete example: closest number
module.json:
{ "id": "closest-number", "version": "1.0.0", "api": ${MODULE_API},
  "name": { "uk": "Найближче число", "ru": "Ближайшее число", "en": "Closest number" },
  "players": { "min": 2 },
  "content": { "type": "object", "required": ["question", "number"], "properties": {
    "question": { "type": "string" }, "number": { "type": "number" } } },
  "settings": { "type": "object", "properties": { "seconds": { "type": "integer", "default": 30 } } },
  "limits": { "maxScore": 1 }, "assets": [] }

index.html:
<!doctype html><html lang="uk"><body><main id="screen"></main><script src="play.js"></script></body></html>

play.js:
const screen = document.getElementById('screen');
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
svoyak.ready().then((game) => {
  let state = game.saved ?? { stage: 'asking', guesses: {} };
  const views = () => {
    const shared = { stage: state.stage, question: game.content?.question, sent: Object.keys(state.guesses).length, total: game.players.length };
    if (state.stage === 'done') { shared.number = game.content.number; shared.guesses = state.guesses; }
    return { all: shared, host: { ...shared, guesses: state.guesses } };
  };
  // The game's answer field, for every seat that hasn't guessed yet.
  const controls = () => state.stage !== 'asking' ? {} : { seats: Object.fromEntries(game.players.filter((p) => state.guesses[p.seat] === undefined).map((p) => [p.seat, ['answer']])) };
  const commit = () => { const shown = views(); game.save(state); game.show(shown); game.controls(controls()); draw(shown.host); };
  const end = () => {
    state = { ...state, stage: 'done' };
    commit();
    const entries = Object.entries(state.guesses).map(([seat, n]) => [Number(seat), Math.abs(n - game.content.number)]);
    const best = Math.min(...entries.map(([, d]) => d));
    game.finish({ scores: entries.filter(([, d]) => d === best).map(([seat]) => ({ seat, delta: game.price })), summary: \`Closest: \${best}\`, recap: [{ text: game.content.question, answer: String(game.content.number) }] });
  };
  function draw(view) {
    screen.replaceChildren(el('div', 'sv-card', view.question ?? ''));
    if (view.stage === 'asking') screen.append(el('div', '', \`\${view.sent} / \${view.total}\`));
    if (view.stage === 'done') screen.append(el('div', 'sv-timer', String(view.number)));
  }
  if (game.me.brain) {
    game.onControl((from, control, value) => {
      const guess = Number(value);
      if (state.stage !== 'asking' || control !== 'answer' || from.role !== 'player' || Number.isNaN(guess)) return;
      state = { ...state, guesses: { ...state.guesses, [from.seat]: guess } };
      if (Object.keys(state.guesses).length === game.players.length) end(); else commit();
    });
    game.onTimer(() => { if (state.stage === 'asking') end(); });
    game.onEndRequested(() => { if (state.stage === 'asking') end(); });
    if (!game.saved) game.timer.start('answer', game.settings.seconds * 1000);
    commit();
  } else game.onView(draw);
});

## Before you answer, check
- Every control you switch on in game.controls is handled in onControl — «pass» included — and does what the rules say. host, all and each seat are lists: ['verdict'], never 'verdict'.
- The host can always move on: while nothing is asked of them, 'next' is on.
- No call is chained on a method that returns nothing: append, appendChild, prepend, replaceChildren, forEach, classList.add/remove, setAttribute.
- draw works for every view: the host's, a player's, a watcher's (all), and before anything happens.
- game.finish is reached exactly once on every way the question can end: someone right, everyone wrong, nobody answering, the host's «end».
- A reload continues: everything the brain needs is in the state it saves.

## When the game reports problems
I will paste the game's messages back to you. An error names the file and line: fix it there. Fix exactly what each message says and hand back every changed file in full.`;
