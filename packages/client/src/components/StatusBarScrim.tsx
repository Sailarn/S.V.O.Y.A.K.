/** The strip under a phone's status bar, in the room's own colour, over everything — only in
 *  the installed app, where the page reaches under the status bar (D-144). Whatever slides
 *  beneath it is hidden there, so the clock and battery always sit on a clean colour. */
export function StatusBarScrim() {
  return <div aria-hidden className="sv-status-scrim" />;
}
