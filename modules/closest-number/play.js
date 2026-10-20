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
    game.finish({ scores: entries.filter(([, d]) => d === best).map(([seat]) => ({ seat, delta: game.price })), summary: `Closest: ${best}` });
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
