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
    game.finish({ scores: entries.filter(([, d]) => d === best).map(([seat]) => ({ seat, delta: game.price })), summary: `Closest: ${best}`, recap: [{ text: game.content.question, answer: String(game.content.number) }] });
  };
  function draw(view) {
    screen.replaceChildren(el('div', 'sv-card', view.question ?? ''));
    if (view.stage === 'asking') screen.append(el('div', '', `${view.sent} / ${view.total}`));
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
