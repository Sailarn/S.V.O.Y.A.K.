// Two clips of one sound with a pause between, as Guess the Song plays its steps: a fixture
// for the sound a viewer chose holding from one clip to the next.
svoyak.ready().then((game) => {
  if (!game.me.brain) return;
  let clip = 1;
  const play = () => {
    game.show({ all: { clip } });
    game.media.play('tone', { fromMs: 0, toMs: 1500, for: 'all' });
  };
  game.media.onEnd(() => {
    game.media.stop();
    game.show({ all: { clip, gap: true } });
    // Longer than a test waits between two looks at the screen, so the pause is never missed.
    if (clip === 1) game.timer.start('gap', 1500);
  });
  game.onTimer(() => {
    clip = 2;
    play();
  });
  play();
});
