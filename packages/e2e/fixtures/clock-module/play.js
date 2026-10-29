// A module with a clock of its own and no `onPause`: every copy counts its own ticks, as a
// module from a chat with its own countdown would.
const screen = document.getElementById('screen');
svoyak.ready().then(() => {
  let ticks = 0;
  screen.textContent = 'ticks 0';
  setInterval(() => {
    ticks += 1;
    screen.textContent = `ticks ${ticks}`;
  }, 100);
});
