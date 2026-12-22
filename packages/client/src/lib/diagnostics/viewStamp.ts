import { viewPrint } from '@svoyak/protocol';

interface HeldView {
  rev: number;
  room: object | null;
}

let heldView: () => HeldView = () => ({ rev: 0, room: null });

/** Where the screen's copy of the room is read from: the room sync names it once. */
export function readViewFrom(read: () => HeldView): void {
  heldView = read;
}

/** Which view this screen holds and its fingerprint (D-223), for the log to hold up against
 *  the server's. Empty outside a room. */
export function viewStamp(): { rev: number; print: string } | Record<string, never> {
  const { rev, room } = heldView();
  return room ? { rev, print: viewPrint(room) } : {};
}
