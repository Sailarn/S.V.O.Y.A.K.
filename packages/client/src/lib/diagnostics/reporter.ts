import type { ClientMessage, DiagnosticReport, ServerMessage } from '@svoyak/protocol';
import { onNoteForLog } from '@/lib/diagnostics/screenNotes';
import { viewStamp } from '@/lib/diagnostics/viewStamp';
import { onSoundChange, soundIsOn } from '@/lib/sound/soundBoard';
import type { ConnectionState } from '@/net/connectionState';

/** How often this screen measures its round trip to the server. */
export const RTT_EVERY_MS = 20_000;
/** How often the measured round trips are summed up and reported. */
export const RTT_REPORT_EVERY_MS = 60_000;
/** Reports held while the screen is not in its room: the newest are kept. */
const HELD_AT_MOST = 100;

const PACK_MEDIA = /\/api\/packs\/[^/]+\/media\/(.+)$/;

type Report = Pick<DiagnosticReport, 'kind' | 'data'>;

/** What the reporter needs of the connection. */
export interface ReportedConnection {
  send: (message: ClientMessage) => void;
  subscribe: (listener: (state: ConnectionState) => void) => () => void;
  onMessage: (listener: (message: ServerMessage) => void) => () => void;
  onDropped: (listener: (kind: ClientMessage['t']) => void) => () => void;
}

/** A pack file's name, from the address a media element plays it from; null for anything
 *  else on the page. */
function packFileOf(target: EventTarget | null): string | null {
  const source = (target as { currentSrc?: unknown } | null)?.currentSrc;
  if (typeof source !== 'string') return null;
  const file = PACK_MEDIA.exec(source)?.[1];
  if (!file) return null;
  try {
    return decodeURIComponent(file);
  } catch {
    return file;
  }
}

/** Tells the server's diagnostics log how this screen is doing (D-137): its round trip, its
 *  reconnects, each pack media file's time to ready, its stalls and failures, and its game
 *  sound going on or off. Listens on its own — to the connection and, for media, to the page
 *  — and never acts on the game. Holds its reports while the screen is not in its room. */
export function startReporter(
  connection: ReportedConnection,
  page: EventTarget,
): { stop: () => void } {
  const held: Report[] = [];
  let inRoom = false;
  let offlineSince: number | null = null;

  const report = (kind: Report['kind'], data: Report['data']) => {
    held.push({ kind, data });
    if (held.length > HELD_AT_MOST) held.shift();
    if (!inRoom) return;
    for (const each of held.splice(0)) connection.send({ t: 'diag', ...each });
  };

  const stopState = connection.subscribe((state) => {
    if (state.status === 'offline') {
      inRoom = false;
      offlineSince ??= Date.now();
    }
    if (state.status === 'online' && offlineSince !== null) {
      report('reconnected', { offlineMs: Date.now() - offlineSince });
      offlineSince = null;
    }
  });

  // Round trips, measured on pings of its own.
  let rtts: number[] = [];
  let waitingFor: number | null = null;
  const stopMessages = connection.onMessage((message) => {
    if (message.t === 'joined') {
      inRoom = true;
      report(soundIsOn() ? 'soundOn' : 'soundOff', {});
    }
    if (message.t === 'pong' && message.echo === waitingFor) {
      rtts.push(Date.now() - message.echo);
      waitingFor = null;
    }
  });
  const pinger = setInterval(() => {
    if (!inRoom) return;
    waitingFor = Date.now();
    connection.send({ t: 'ping', at: waitingFor });
  }, RTT_EVERY_MS);
  const rttReporter = setInterval(() => {
    if (rtts.length === 0) return;
    const total = rtts.reduce((sum, rtt) => sum + rtt, 0);
    report('rtt', {
      minMs: Math.min(...rtts),
      averageMs: Math.round(total / rtts.length),
      maxMs: Math.max(...rtts),
      samples: rtts.length,
      ...viewStamp(),
    });
    rtts = [];
  }, RTT_REPORT_EVERY_MS);

  // Media, from the page: media events do not bubble, so they are caught on the way down.
  const loading = new WeakMap<EventTarget, number>();
  const stalled = new WeakMap<EventTarget, number>();
  const onMedia = (event: Event) => {
    const file = packFileOf(event.target);
    if (!file || !event.target) return;
    const now = Date.now();
    if (event.type === 'loadstart') loading.set(event.target, now);
    if (event.type === 'canplay') {
      const startedAt = loading.get(event.target);
      if (startedAt !== undefined) report('mediaReady', { file, ms: now - startedAt });
      loading.delete(event.target);
    }
    if (event.type === 'waiting') stalled.set(event.target, now);
    if (event.type === 'playing') {
      const since = stalled.get(event.target);
      if (since !== undefined) report('mediaStall', { file, ms: now - since });
      stalled.delete(event.target);
    }
    if (event.type === 'error') report('mediaError', { file });
  };
  const MEDIA_EVENTS = ['loadstart', 'canplay', 'waiting', 'playing', 'error'];
  for (const type of MEDIA_EVENTS) page.addEventListener(type, onMedia, true);

  const stopSound = onSoundChange(() => report(soundIsOn() ? 'soundOn' : 'soundOff', {}));
  const stopNotes = onNoteForLog((note) => report(note.kind, note.data));
  const stopDropped = connection.onDropped((kind) => report('dropped', { t: kind }));

  return {
    stop: () => {
      stopState();
      stopMessages();
      stopSound();
      stopNotes();
      stopDropped();
      clearInterval(pinger);
      clearInterval(rttReporter);
      for (const type of MEDIA_EVENTS) page.removeEventListener(type, onMedia, true);
    },
  };
}
