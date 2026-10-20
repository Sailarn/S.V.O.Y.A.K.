// Самий Умний (docs/14-module-catalogue.md §1): the picker — or whoever the picker hands it to —
// answers as many of the set's questions as they can before one timer runs out. The host reads
// each one and marks it; a pass costs nothing. Right answers × the cell's price.
//
// The host's copy is the brain: it alone has the questions, keeps the state, and shows each
// screen what it may see. Everyone else draws the view the brain showed them and sends input.

const screen = document.getElementById('screen');

/** A small builder: an element, its class, its text, its children. */
function element(tag, { className, text, onClick } = {}, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  if (onClick) node.addEventListener('click', onClick);
  for (const child of children) if (child) node.append(child);
  return node;
}

const button = (label, onClick) =>
  element('button', { className: 'sv-button', text: label, onClick });

/** The time left on the set, drawn from the game's own clock. */
function timerLine(game) {
  const timer = game.timer.get('set');
  const seconds = timer ? Math.ceil(timer.remainingMs / 1000) : null;
  return element('div', { className: 'timer', text: seconds === null ? '' : `${seconds}` });
}

svoyak.ready().then((game) => {
  const questions = game.content?.questions ?? [];
  const settings = { seconds: 60, who: 'picker', ...game.settings };

  // The brain's state: where the set stands. Saved with every change, so a reload resumes.
  let state = game.saved ?? {
    stage: settings.who === 'picker-hands' ? 'choosing' : 'intro',
    player: settings.who === 'picker-hands' ? null : game.picker,
    index: 0,
    marks: [],
    typed: null,
  };

  const nameOf = (seat) => game.players.find((player) => player.seat === seat)?.name ?? '';

  /** What each screen may see right now — the answer only on the host's. */
  function views() {
    const current = questions[state.index];
    const shared = {
      stage: state.stage,
      player: state.player,
      playerName: nameOf(state.player),
      index: state.index,
      total: questions.length,
      text: state.stage === 'playing' ? current?.text : undefined,
    };
    if (state.stage === 'done') {
      const right = state.marks.filter((mark) => mark === 'right').length;
      shared.list = questions.map((question, index) => ({
        text: question.text,
        answer: question.answer,
        mark: state.marks[index] ?? 'left',
      }));
      shared.right = right;
      shared.points = right * game.price;
    }
    const seats = {};
    if (state.player !== null) seats[state.player] = { ...shared, mine: true };
    return {
      all: shared,
      seats,
      host: {
        ...shared,
        answer: state.stage === 'playing' ? current?.answer : undefined,
        typed: state.typed,
      },
    };
  }

  function commit() {
    game.save(state);
    game.show(views());
    if (game.me.brain) draw(views().host);
  }

  function next(mark) {
    state = { ...state, marks: [...state.marks, mark], index: state.index + 1, typed: null };
    if (state.index >= questions.length) end();
    else commit();
  }

  function end() {
    game.timer.stop('set');
    state = { ...state, stage: 'done' };
    commit();
    const right = state.marks.filter((mark) => mark === 'right').length;
    game.finish({
      scores:
        state.player === null
          ? []
          : [
              {
                seat: state.player,
                delta: right * game.price,
                note: `${right} / ${questions.length}`,
              },
            ],
      summary: `${nameOf(state.player)}: ${right} / ${questions.length}`,
    });
  }

  if (game.me.brain) {
    game.onInput((from, data) => {
      if (from.role === 'host' && data.start && state.stage === 'intro') {
        state = { ...state, stage: 'playing' };
        game.timer.start('set', settings.seconds * 1000);
        commit();
      }
      if (from.role === 'host' && data.mark && state.stage === 'playing') next(data.mark);
      if (from.seat === state.player && state.stage === 'playing') {
        if (data.pass) next('pass');
        if (typeof data.answer === 'string') {
          state = { ...state, typed: data.answer.slice(0, 200) };
          commit();
        }
      }
      if (from.seat === game.picker && data.choose !== undefined && state.stage === 'choosing') {
        state = { ...state, player: data.choose, stage: 'intro' };
        commit();
      }
    });
    game.onTimer((name) => {
      if (name === 'set' && state.stage === 'playing') end();
    });
    game.onEndRequested(() => {
      if (state.stage !== 'done') end();
    });
    commit();
  } else {
    game.onView(draw);
  }

  /** One screen, drawn from its view. The host's buttons send input to the brain, which is
   *  this very copy — the same path as everybody's. */
  function draw(view) {
    if (!view) return;
    screen.replaceChildren();
    const isHost = game.me.role === 'host';

    if (view.stage === 'choosing') {
      if (game.me.seat === game.picker) {
        screen.append(
          element('div', { className: 'question', text: 'Кому віддати Самого Умного?' }),
        );
        screen.append(
          element(
            'div',
            { className: 'row' },
            ...game.players.map((player) =>
              button(player.name, () => game.input({ choose: player.seat })),
            ),
          ),
        );
      } else {
        screen.append(element('div', { text: `${nameOf(game.picker)} вибирає, хто гратиме` }));
      }
      return;
    }

    if (view.stage === 'intro') {
      screen.append(
        element('div', { className: 'question', text: `Самий Умний: ${view.playerName}` }),
      );
      screen.append(
        element('div', { text: `${view.total} питань · ${settings.seconds} с на все` }),
      );
      if (isHost) screen.append(button('Почати', () => game.input({ start: true })));
      return;
    }

    if (view.stage === 'playing') {
      screen.append(timerLine(game));
      screen.append(element('div', { text: `${view.index + 1} / ${view.total}` }));
      screen.append(element('div', { className: 'question', text: view.text ?? '' }));
      if (isHost) {
        screen.append(element('div', { className: 'answer', text: view.answer ?? '' }));
        if (view.typed) screen.append(element('div', { text: `Написав(-ла): ${view.typed}` }));
        screen.append(
          element(
            'div',
            { className: 'row' },
            button('✓', () => game.input({ mark: 'right' })),
            button('✗', () => game.input({ mark: 'wrong' })),
          ),
        );
      }
      if (view.mine) {
        const field = element('input', { className: 'sv-input' });
        field.placeholder = 'Відповідь або вголос';
        field.addEventListener('keydown', (event) => {
          if (event.key === 'Enter') game.input({ answer: field.value });
        });
        screen.append(
          field,
          element(
            'div',
            { className: 'row' },
            button('Пас', () => game.input({ pass: true })),
          ),
        );
      }
      return;
    }

    screen.append(
      element('div', {
        className: 'question',
        text: `${view.playerName}: ${view.right} з ${view.total} · +${view.points}`,
      }),
    );
    const list = element('ul', { className: 'list' });
    const glyph = { right: '✓', wrong: '✗', pass: '—', left: '·' };
    for (const item of view.list ?? []) {
      list.append(element('li', { text: `${glyph[item.mark]} ${item.text} — ${item.answer}` }));
    }
    screen.append(list);
  }

  // Redraws the timer between views, from the game's clock.
  setInterval(() => {
    const line = screen.querySelector('.timer');
    if (line) line.replaceWith(timerLine(game));
  }, 250);
});
