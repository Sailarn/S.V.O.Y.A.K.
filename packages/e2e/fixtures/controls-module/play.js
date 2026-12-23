// The game's own e2e fixture, not a module to ship: every control the game draws for a module,
// in one question. The host's «Next» opens the buzzer; the winner answers (typed or aloud) or
// passes, on the step or on the whole question; a wrong answer or either pass locks that seat
// out and reopens the buzzer for the rest; the host's verdict, at the multiplier they chose,
// ends it with a proposal.

const screen = document.getElementById('screen');

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

svoyak.ready().then((game) => {
  const nameOf = (seat) => game.players.find((player) => player.seat === seat)?.name ?? '';
  let state = game.saved ?? { stage: 'intro', answering: null, locked: [], winner: null };

  const views = () => ({ all: { ...state, question: game.content?.question } });

  function controls() {
    if (state.stage === 'intro') return { host: ['next'] };
    if (state.stage !== 'racing' || state.answering === null) return {};
    return {
      answering: state.answering,
      hostAnswer: game.content?.answer ?? null,
      host: ['verdict', 'multiplier'],
      seats: { [state.answering]: ['answer', 'pass', 'passAll'] },
    };
  }

  function commit() {
    const shown = views();
    game.save(state);
    game.show(shown);
    game.controls(controls());
    draw(shown.all);
  }

  function finish(winner, multiplier = 1) {
    game.race.close();
    state = { ...state, stage: 'done', answering: null, winner };
    commit();
    game.finish({
      scores: winner === null ? [] : [{ seat: winner, delta: Math.round(game.price * multiplier) }],
      summary: winner === null ? 'nobody' : `${nameOf(winner)} +${game.price}`,
    });
  }

  function lockOut() {
    const locked = [...state.locked, state.answering];
    const left = game.players.map((player) => player.seat).filter((seat) => !locked.includes(seat));
    state = { ...state, answering: null, locked };
    if (left.length === 0) return finish(null);
    game.race.open({ seats: left });
    commit();
  }

  function draw(view) {
    if (!view) return;
    screen.replaceChildren(element('p', view.question ?? ''));
    if (view.stage === 'done') {
      screen.append(element('p', view.winner === null ? 'nobody' : `✓ ${nameOf(view.winner)}`));
    }
  }

  if (game.me.brain) {
    game.onControl((_from, control, _value, multiplier) => {
      if (control === 'next' && state.stage === 'intro') {
        state = { ...state, stage: 'racing' };
        game.race.open();
        commit();
      }
      if (state.stage !== 'racing' || state.answering === null) return;
      if (control === 'right') finish(state.answering, multiplier ?? 1);
      if (control === 'wrong' || control === 'pass' || control === 'passAll') lockOut();
    });
    game.onRace((seat) => {
      if (state.stage !== 'racing') return;
      state = { ...state, answering: seat };
      commit();
    });
    game.onEndRequested(() => {
      if (state.stage !== 'done') finish(null);
    });
    commit();
  } else {
    game.onView(draw);
  }
});
