// A module whose cell asks the pack for one song, and plays it: a fixture for the editor's
// «pack-audio» field, where the pack author picks the song or adds one from disk.
svoyak.ready().then((game) => {
  if (!game.me.brain) return;
  game.show({ all: {} });
  if (game.content.song) game.media.playFile(game.content.song, { for: 'all' });
});
