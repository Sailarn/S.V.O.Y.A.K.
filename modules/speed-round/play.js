// Самий Умний (docs/14-module-catalogue.md §1): the picker — or whoever the picker hands it to —
// answers as many of the set's questions as they can before one timer runs out. The host reads
// each one and marks it; a pass costs nothing. Right answers × the cell's price.
//
// The module paints the stage only: the question, the set's timer, the list at the end. The
// answer field, «Пас», the host's ✓ / ✗ and «Далі» are the game's own controls, switched on
// here with game.controls and heard with game.onControl.
//
// The host's copy is the brain: it alone has the questions, keeps the state, and shows each
// screen what it may see. Everyone else draws the view the brain showed them.

const screen = document.getElementById('screen');
const GLYPHS = { right: '✓', wrong: '✗', pass: '—', left: '·' };

/** A small builder: an element, its class, its text, its children. */
function element(tag, { className, text } = {}, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  for (const child of children) if (child) node.append(child);
  return node;
}

/** The time left on the set, drawn from the game's own clock. */
function timerLine(game) {
  const timer = game.timer.get('set');
  const seconds = timer ? Math.ceil(timer.remainingMs / 1000) : null;
  return element('div', {
    className: 'sv-timer timer',
    text: seconds === null ? '' : `${seconds}`,
  });
}

svoyak.ready().then((game) => {
  const questions = game.content?.questions ?? [];
  const settings = { seconds: 60, who: 'picker', ...game.settings };
  const handsOver = settings.who === 'picker-hands';

  // The brain's state: where the set stands. Saved with every change, so a reload resumes.
  let state = game.saved ?? {
    stage: handsOver ? 'choosing' : 'intro',
    player: handsOver ? null : game.picker,
    index: 0,
    marks: [],
    typed: null,
  };

  const nameOf = (seat) => game.players.find((player) => player.seat === seat)?.name ?? '';
  const rightCount = () => state.marks.filter((mark) => mark === 'right').length;

  /** What each screen may see right now — the answer only on the host's. */
  function views() {
    const current = questions[state.index];
    const shared = {
      stage: state.stage,
      playerName: nameOf(state.player),
      pickerName: nameOf(game.picker),
      index: state.index,
      total: questions.length,
      text: state.stage === 'playing' ? current?.text : undefined,
    };
    if (state.stage === 'done') {
      shared.list = questions.map((question, index) => ({
        text: question.text,
        answer: question.answer,
        mark: state.marks[index] ?? 'left',
      }));
      shared.right = rightCount();
      shared.points = shared.right * game.price;
    }
    const playing = state.stage === 'playing';
    return {
      all: shared,
      host: { ...shared, answer: playing ? current?.answer : undefined, typed: state.typed },
    };
  }

  /** The game's controls for this moment of the set. */
  function controls() {
    const seat = String(state.player);
    if (state.stage === 'choosing') return { seats: { [game.picker]: ['choose'] } };
    if (state.stage === 'intro') return { answering: state.player, host: ['next'] };
    if (state.stage === 'playing') {
      return { answering: state.player, host: ['verdict'], seats: { [seat]: ['answer', 'pass'] } };
    }
    return {};
  }

  function commit() {
    const shown = views();
    game.save(state);
    game.show(shown);
    game.controls(controls());
    draw(shown.host);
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
    const right = rightCount();
    const scores =
      state.player === null
        ? []
        : [
            {
              seat: state.player,
              delta: right * game.price,
              note: `${right} / ${questions.length}`,
            },
          ];
    game.finish({ scores, summary: `${nameOf(state.player)}: ${right} / ${questions.length}` });
  }

  /** What each of the game's controls does, at the stage it is on for. */
  const onControl = {
    choose: (from, value) => {
      if (state.stage !== 'choosing' || from.seat !== game.picker) return;
      state = { ...state, player: Number(value), stage: 'intro' };
      commit();
    },
    next: () => {
      if (state.stage !== 'intro') return;
      state = { ...state, stage: 'playing' };
      game.timer.start('set', settings.seconds * 1000);
      commit();
    },
    right: () => state.stage === 'playing' && next('right'),
    wrong: () => state.stage === 'playing' && next('wrong'),
    pass: (from) => state.stage === 'playing' && from.seat === state.player && next('pass'),
    answer: (from, value) => {
      if (state.stage !== 'playing' || from.seat !== state.player) return;
      state = { ...state, typed: String(value).slice(0, 200) };
      commit();
    },
  };

  function drawChoosing(view) {
    return [
      element('div', { className: 'question', text: `${view.pickerName} вибирає, хто гратиме` }),
    ];
  }

  function drawIntro(view) {
    return [
      element('div', { className: 'title', text: 'Самий Умний' }),
      element('div', { className: 'question', text: view.playerName }),
      element('div', {
        className: 'note',
        text: `${view.total} питань · ${settings.seconds} с на все`,
      }),
    ];
  }

  function drawPlaying(view) {
    return [
      timerLine(game),
      element('div', { className: 'note', text: `${view.index + 1} / ${view.total}` }),
      element('div', { className: 'question', text: view.text ?? '' }),
      view.answer ? element('div', { className: 'answer', text: view.answer }) : null,
      view.typed ? element('div', { className: 'note', text: `«${view.typed}»` }) : null,
    ];
  }

  function drawDone(view) {
    const items = (view.list ?? []).map((item) =>
      element('li', { text: `${GLYPHS[item.mark]} ${item.text} — ${item.answer}` }),
    );
    return [
      element('div', {
        className: 'question',
        text: `${view.playerName}: ${view.right} з ${view.total} · +${view.points}`,
      }),
      element('ul', { className: 'list' }, ...items),
    ];
  }

  const STAGES = { choosing: drawChoosing, intro: drawIntro, playing: drawPlaying, done: drawDone };

  /** One screen, drawn from its view. */
  function draw(view) {
    if (!view) return;
    screen.replaceChildren(...STAGES[view.stage](view).filter(Boolean));
  }

  if (game.me.brain) {
    game.onControl((from, control, value) => onControl[control]?.(from, value));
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

  // Redraws the timer between views, from the game's clock.
  setInterval(() => {
    const line = screen.querySelector('.timer');
    if (line) line.replaceWith(timerLine(game));
  }, 250);
});
