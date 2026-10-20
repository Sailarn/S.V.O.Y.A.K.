// A picture revealed in stages (docs/14-module-catalogue.md §4): the picture uncovers tile by
// tile on a timer; anyone may buzz; the sooner a right answer comes, the more it is worth. A
// wrong answer locks that player out and the uncovering goes on.
//
// It leans on what Самий Умний doesn't: the game's fair buzzer, a timer the brain pauses and
// resumes, the buzzer reopened for some seats only, and an asset of the module's own.

const screen = document.getElementById('screen');
const TILES = 16;

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function button(label, onClick, primary) {
  const node = element('button', primary ? 'sv-button sv-primary' : 'sv-button', label);
  node.addEventListener('click', onClick);
  return node;
}

/** Which tiles are open at a stage: the same order on every screen, so all see one picture. */
function openTiles(stage, stages) {
  const order = [5, 10, 0, 15, 6, 9, 3, 12, 1, 14, 7, 8, 2, 13, 4, 11];
  return order.slice(0, Math.round((stage / stages) * TILES));
}

svoyak.ready().then((game) => {
  const settings = { stages: 4, stageSeconds: 4, ...game.settings };
  const seats = game.players.map((player) => player.seat);
  const nameOf = (seat) => game.players.find((player) => player.seat === seat)?.name ?? '';

  let state = game.saved ?? { stage: 1, done: false, winner: null, locked: [], result: null };

  function views() {
    const shared = {
      stage: state.stage,
      done: state.done,
      winner: state.winner,
      winnerName: nameOf(state.winner),
      locked: state.locked,
      result: state.result,
    };
    return { all: shared, host: { ...shared, answer: game.content?.answer } };
  }

  function commit() {
    const shown = views();
    game.save(state);
    game.show(shown);
    draw(shown.host);
  }

  function finish(seat) {
    game.timer.stop('stage');
    game.race.close();
    // The sooner, the more: the share of the picture still covered, of the price.
    const hidden = Math.max(1, settings.stages - state.stage + 1);
    const delta = seat === null ? 0 : Math.round((game.price * hidden) / settings.stages);
    state = { ...state, done: true, winner: seat, result: delta };
    commit();
    game.finish({
      scores: seat === null ? [] : [{ seat, delta, note: `${state.stage} / ${settings.stages}` }],
      summary: seat === null ? 'Nobody' : `${nameOf(seat)} +${delta}`,
    });
  }

  if (game.me.brain) {
    game.onRace((seat) => {
      if (state.done || state.winner !== null) return;
      game.timer.pause('stage');
      state = { ...state, winner: seat };
      commit();
    });
    game.onTimer((name) => {
      if (name !== 'stage' || state.done) return;
      if (state.stage >= settings.stages) return finish(null);
      state = { ...state, stage: state.stage + 1 };
      game.timer.start('stage', settings.stageSeconds * 1000);
      commit();
    });
    game.onInput((from, data) => {
      if (from.role !== 'host' || state.winner === null || state.done) return;
      if (data.mark === 'right') return finish(state.winner);
      const locked = [...state.locked, state.winner];
      state = { ...state, winner: null, locked };
      const left = seats.filter((seat) => !locked.includes(seat));
      if (left.length === 0) return finish(null);
      game.race.open({ seats: left });
      game.timer.resume('stage');
      commit();
    });
    game.onEndRequested(() => {
      if (!state.done) finish(null);
    });
    if (!game.saved) {
      game.race.open();
      game.timer.start('stage', settings.stageSeconds * 1000);
    }
    commit();
  } else {
    game.onView(draw);
  }

  function draw(view) {
    if (!view) return;
    screen.replaceChildren();
    const picture = element('div', 'picture');
    const image = element('img');
    image.src = game.media.url('picture');
    image.alt = '';
    const tiles = element('div', 'tiles');
    const open = view.done ? [...Array(TILES).keys()] : openTiles(view.stage, settings.stages);
    for (let tile = 0; tile < TILES; tile += 1) {
      tiles.append(element('div', open.includes(tile) ? 'tile open' : 'tile'));
    }
    picture.append(image, tiles);
    screen.append(picture, element('div', 'note', `${view.stage} / ${settings.stages}`));

    if (view.done) {
      screen.append(
        element(
          'div',
          'sv-card',
          view.winner === null ? 'Ніхто' : `${view.winnerName} +${view.result}`,
        ),
      );
      return;
    }
    if (view.winner !== null) {
      screen.append(element('div', 'sv-card', `Відповідає ${view.winnerName}`));
      if (game.me.role === 'host') {
        screen.append(element('div', 'note', view.answer ?? ''));
        const marks = element('div', 'row');
        marks.append(
          button('✓', () => game.input({ mark: 'right' }), true),
          button('✗', () => game.input({ mark: 'wrong' })),
        );
        screen.append(marks);
      }
      return;
    }
    const me = game.me.seat;
    if (game.me.role === 'player' && me !== null && !view.locked.includes(me)) {
      screen.append(button('Знаю!', () => game.race.press(), true));
    }
  }
});
