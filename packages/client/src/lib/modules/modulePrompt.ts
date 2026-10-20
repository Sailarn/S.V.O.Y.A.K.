import { MODULE_API } from '@svoyak/protocol';

// What «Створити модуль» gives the author to paste into any AI chat (docs/03-modules.md §9,
// D-13's budget kept): the whole API, the rules, the kit and one complete small module — under
// ~5k tokens, self-contained, for a model that knows nothing about the game and can't browse.
// It carries the API version, so a module made from an old copy fails loudly.

export const MODULE_PROMPT = `You are writing a module for S.V.O.Y.A.K, a quiz game played by a host and players on their phones, with a TV. A module is a small web game that takes over one cell of the board. Write it exactly to this spec (module API ${MODULE_API}). Ask me what the module should do if I haven't said.

## What you hand back
A folder with:
- module.json — the manifest (below)
- index.html — one page; every screen (host, players, TV) loads it
- play.js, and style.css if you need it — linked from index.html by their names
- assets/ — images, audio, video the module ships with, listed in module.json
Nothing outside the folder can load: no CDNs, no web fonts, no fetch. Keep it all under 10 MB.

## module.json
{
  "id": "closest-number",            // lowercase, digits, dashes
  "version": "1.0.0",
  "api": ${MODULE_API},
  "name": { "uk": "…", "ru": "…", "en": "…" },
  "players": { "min": 2 },           // add "max" if needed
  "content": { "type": "object", "properties": { … } },   // JSON Schema of what the pack author types in
  "settings": { "type": "object", "properties": { … } },  // JSON Schema, with "default" on each
  "limits": { "maxScore": 1 },       // most points a seat can win or lose, × the cell's price
  "assets": [{ "name": "intro", "file": "assets/intro.mp4", "type": "video" }]
}

## How a module works
Every device runs its own copy. The HOST's copy is the BRAIN: only it gets the content (answers included), keeps the state, and decides. It publishes a VIEW for each screen; other copies only draw the view they get and send INPUT to the brain. Copies never talk to each other.
- Put an answer in a view only when that screen may see it (usually: host's view only).
- Save the brain's state with every change: after a reload the brain gets it back in game.saved and must continue from it.
- The host's own buttons send input too (game.input), like everyone's; the brain hears them in onInput.
- End by calling game.finish once. The host then accepts or declines your proposal.

## The API — everything there is
const game = await svoyak.ready();
game.me          // { role: 'host'|'player'|'watcher', seat: number|null, brain: boolean }
game.players     // [{ seat, name, pic }]
game.picker      // seat that picked the cell
game.price       // the cell's price
game.settings    // settings, defaults filled in
game.language    // 'uk'|'ru'|'en'
// brain only:
game.content     // the cell's content
game.saved       // last saved state, or undefined on a fresh start
game.save(state)                         // any JSON
game.show({ host, all, seats: { 2: … } }) // views; a seat without its own gets all
game.onInput((from, data) => …)          // from: { role, seat }
game.timer.start(name, ms) / .pause(name) / .resume(name) / .stop(name)
game.onTimer((name) => …)                // a timer ran out
game.race.open({ seats })                // fair buzzer for these seats (all by default)
game.race.close()
game.onRace((seat) => …)                 // who won the buzzer
game.media.play(name, { fromMs, toMs, for: 'all'|'host'|seat })  // everyone hears it in sync
game.media.stop()
game.onEndRequested(() => …)             // the host pressed «end»: finish within 3 seconds
game.finish({ scores: [{ seat, delta, note }], summary })  // whole numbers, once
// every copy:
game.onView((view) => …)                 // called with the current view, then each change
game.input(data)                         // players and host only
game.race.press()                        // a player's buzzer press
game.timer.get(name)                     // { remainingMs, running } for drawing a countdown
game.media.url(name)                     // an asset as a URL for <img>/<video>
game.onPause((paused) => …)
game.now()                               // the room's clock

## Look
The game gives you its colours as CSS variables: --sv-surface-2, --sv-fg, --sv-fg-muted, --sv-accent, --sv-on-accent, --sv-line, --sv-green-300, --sv-red-300, --sv-font-ui, --sv-font-mono, --sv-radius-md. Use them, never your own colours. Use the kit classes: sv-button (sv-button sv-primary for the main one), sv-input, sv-card, sv-timer. Text at least 14px. It must work on a phone 360px wide and on a TV. The body background stays transparent.

## Rules — a module breaking one is refused
- No fetch, XMLHttpRequest, WebSocket, sendBeacon, WebRTC, localStorage, cookies, window.open, parent or top: they are blocked.
- No <script src> or <link> to anything outside the folder.
- Only the brain calls save, show, timer, race.open/close, media.play, finish.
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
    const shared = { stage: state.stage, question: game.content?.question, sent: Object.keys(state.guesses).map(Number) };
    if (state.stage === 'done') { shared.number = game.content.number; shared.guesses = state.guesses; }
    return { all: shared, host: { ...shared, guesses: state.guesses } };
  };
  const commit = () => { game.save(state); game.show(views()); draw(views().host); };
  const end = () => {
    state = { ...state, stage: 'done' };
    commit();
    const entries = Object.entries(state.guesses).map(([seat, n]) => [Number(seat), Math.abs(n - game.content.number)]);
    const best = Math.min(...entries.map(([, d]) => d));
    game.finish({ scores: entries.filter(([, d]) => d === best).map(([seat]) => ({ seat, delta: game.price })), summary: \`Closest: \${best}\` });
  };
  function draw(view) {
    screen.replaceChildren(el('div', 'sv-card', view.question ?? ''));
    if (view.stage === 'asking' && game.me.role === 'player' && !view.sent.includes(game.me.seat)) {
      const field = el('input', 'sv-input'); field.type = 'number';
      const send = el('button', 'sv-button sv-primary', 'Send');
      send.onclick = () => game.input({ guess: Number(field.value) });
      screen.append(field, send);
    }
    if (view.stage === 'done') screen.append(el('div', 'sv-timer', String(view.number)));
  }
  if (game.me.brain) {
    game.onInput((from, data) => {
      if (state.stage !== 'asking' || from.role !== 'player' || typeof data.guess !== 'number') return;
      state = { ...state, guesses: { ...state.guesses, [from.seat]: data.guess } };
      if (Object.keys(state.guesses).length === game.players.length) end(); else commit();
    });
    game.onTimer(() => { if (state.stage === 'asking') end(); });
    game.onEndRequested(() => { if (state.stage === 'asking') end(); });
    if (!game.saved) game.timer.start('answer', game.settings.seconds * 1000);
    commit();
  } else game.onView(draw);
});

## When the game reports problems
I will paste the game's messages back to you. Fix exactly what each says and hand back the whole folder again.`;
