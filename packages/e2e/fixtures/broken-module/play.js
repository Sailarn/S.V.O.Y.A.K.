// A module with the slip an AI chat made in a real one: append() returns nothing, so the
// chained .lastChild throws on every draw. The test table must say where.
const screen = document.getElementById('screen');
function draw() {
  const card = document.createElement('div');
  card.append(document.createElement('div')).lastChild.textContent = 'stage';
  screen.replaceChildren(card);
}
svoyak.ready().then((game) => {
  game.show({ all: {} });
  draw();
});
