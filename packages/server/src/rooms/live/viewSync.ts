import { diffView, type RoomView, viewPrint } from '@svoyak/protocol';
import type { WebSocket } from 'ws';

/** The view a screen was sent last and its count (D-206): what the next patch is made
 *  against. `joined` is count 0. */
interface SentView {
  view: unknown;
  rev: number;
}

const sentViews = new WeakMap<WebSocket, SentView>();

/** One viewer's view in this broadcast, and its patches already worked out, by the view
 *  each was made against — screens sent the same view last share one. */
export interface ViewBuild {
  view: unknown;
  json: string;
  opsAgainst: Map<unknown, string>;
}

/** The view as the screen will hold it: a copy, never the room's own objects — those change
 *  in place, and the next patch would then be made against the room as it is now. */
export function viewBuild(view: unknown): ViewBuild {
  const json = JSON.stringify(view);
  return { view: JSON.parse(json), json, opsAgainst: new Map() };
}

/** A screen just let in got the whole room with `joined`: its view, count 0. */
export function viewSentWithJoin(socket: WebSocket, room: RoomView): void {
  const { feed: _feed, ...view } = room;
  sentViews.set(socket, { view: JSON.parse(JSON.stringify(view)), rev: 0 });
}

/** Which view this screen was sent last, and its fingerprint (D-223): what the log holds
 *  up against the screen's own, to see a copy fallen out of step. Null before it joined. */
export function sentViewStamp(socket: WebSocket): { rev: number; print: string } | null {
  const sent = sentViews.get(socket);
  if (!sent || typeof sent.view !== 'object' || sent.view === null) return null;
  return { rev: sent.rev, print: viewPrint(sent.view) };
}

/** The whole room, for a screen with nothing to patch or that asked for it. */
export function wholeRoomPayload(socket: WebSocket, build: ViewBuild, feedJson: string): string {
  const rev = (sentViews.get(socket)?.rev ?? 0) + 1;
  sentViews.set(socket, { view: build.view, rev });
  return `{"t":"room","rev":${rev},"room":${build.json},"feed":${feedJson}}`;
}

/** What this screen is sent for the change (D-206): only what differs from the view it holds,
 *  or the whole room when that is no bigger — nothing at all when nothing it sees changed. */
export function updatePayload(
  socket: WebSocket,
  build: ViewBuild,
  feedJson: string,
): string | null {
  const sent = sentViews.get(socket);
  if (!sent) return wholeRoomPayload(socket, build, feedJson);

  let opsJson = build.opsAgainst.get(sent.view);
  if (opsJson === undefined) {
    opsJson = JSON.stringify(diffView(sent.view, build.view));
    build.opsAgainst.set(sent.view, opsJson);
  }
  if (opsJson === '[]' && feedJson === '[]') {
    // Nothing new to see: the screen's view already is this one.
    sentViews.set(socket, { view: build.view, rev: sent.rev });
    return null;
  }
  if (opsJson.length >= build.json.length) return wholeRoomPayload(socket, build, feedJson);

  const rev = sent.rev + 1;
  sentViews.set(socket, { view: build.view, rev });
  return `{"t":"room_patch","base":${sent.rev},"rev":${rev},"ops":${opsJson},"feed":${feedJson}}`;
}
