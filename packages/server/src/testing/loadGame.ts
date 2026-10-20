// One whole game against a running server, played by bots, to see how the server holds it:
//   pnpm --filter @svoyak/server exec tsx src/testing/loadGame.ts <server url> <pack.siq> [players] [watchers] [games]
// The host reacts to every state the way a person would — picks, moves on, opens the
// buzzers, judges — the players buzz, stake and answer, and every screen downloads each
// round's media as the app does (D-133). It reports round trips, how long buzzes take to be
// settled, and what the media cost. Not a test the suite runs: a tool for a hosted server.
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import {
  type CreatedRoom,
  DEFAULT_SOUND_MAP,
  type RoomView as FullRoomView,
  type OpenQuestion,
  PACK_NAME_HEADER,
  PACKS_PATH,
  type PackUploadResult,
  parseServerMessage,
  ROOMS_PATH,
  SOCKET_PATH,
} from '@svoyak/protocol';
import { folderFor, type Pack } from '@svoyak/siq';
import { WebSocket } from 'ws';

/** A room as a broadcast carries it: the feed travels on its own. */
type RoomView = Omit<FullRoomView, 'feed'>;

const [base = '', packFile = '', playerArg = '8', watcherArg = '3', gameArg = '1'] =
  process.argv.slice(2);
const PLAYERS = Number(playerArg);
const WATCHERS = Number(watcherArg);
/** Games played at once, each its own room and table. */
const GAMES = Number(gameArg);
const REPORT_EVERY_MS = 60_000;
/** How long the host waits on a state that does not move before giving the question up. */
const STUCK_MS = 6_000;
/** A person's reaction to a buzzer opening: somewhere in this range. */
const BUZZ_DELAY_MS = [150, 900] as const;
const PING_EVERY_MS = 2_000;
const GAME_LIMIT_MS = 20 * 60_000;
const RULES = {
  thinkSeconds: 10,
  answerSeconds: 10,
  falseStart: true,
  falseStartSeconds: 3,
  penalty: true,
  automatic: false,
  watchersOnlySound: false,
  finalForEveryone: false,
  autoPause: false,
  soundMap: DEFAULT_SOUND_MAP,
};

function say(line: string): void {
  process.stdout.write(`[load] ${line}\n`);
}

function between([low, high]: readonly [number, number]): number {
  return low + Math.random() * (high - low);
}

function percentile(values: number[], share: number): number {
  const sorted = [...values].sort((left, right) => left - right);
  return Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0);
}

async function uploadPack(): Promise<PackUploadResult> {
  const response = await fetch(`${base}${PACKS_PATH}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/octet-stream',
      [PACK_NAME_HEADER]: encodeURIComponent(basename(packFile)),
    },
    body: readFileSync(packFile),
  });
  if (response.status !== 201)
    throw new Error(`upload: ${response.status} ${await response.text()}`);
  return (await response.json()) as PackUploadResult;
}

async function openRoom(packId: string): Promise<CreatedRoom> {
  const response = await fetch(`${base}${ROOMS_PATH}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'Навантаження', packId, players: PLAYERS, rules: RULES }),
  });
  if (response.status !== 201) throw new Error(`room: ${response.status} ${await response.text()}`);
  return (await response.json()) as CreatedRoom;
}

// What every screen downloads

const media = { files: 0, bytes: 0, failed: 0, ms: [] as number[] };

function roundEntries(pack: Pack, roundIndex: number): string[] {
  const entries = new Set<string>();
  for (const theme of pack.rounds[roundIndex]?.themes ?? []) {
    for (const question of theme.questions) {
      const items = [
        ...question.prompt,
        ...(question.options ?? []).flatMap((option) => option.content),
        ...question.answerContent,
      ];
      for (const item of items) {
        if (item.source === 'pack' && item.kind !== 'text') {
          entries.add(`${folderFor(item.kind)}/${item.value}`);
        }
      }
    }
  }
  return [...entries];
}

/** One screen loading a round's media, a file at a time, as the app's preload does. */
async function preload(packId: string, entries: string[]): Promise<void> {
  for (const entry of entries) {
    const path = entry.split('/').map(encodeURIComponent).join('/');
    const startedAt = Date.now();
    try {
      const response = await fetch(`${base}${PACKS_PATH}/${packId}/media/${path}`);
      const body = await response.arrayBuffer();
      if (!response.ok) throw new Error(String(response.status));
      media.files += 1;
      media.bytes += body.byteLength;
      media.ms.push(Date.now() - startedAt);
    } catch {
      media.failed += 1;
    }
  }
}

// Screens

interface Screen {
  socket: WebSocket;
  seat: number | null;
  room: RoomView | null;
  roundTrips: number[];
  send: (message: Record<string, unknown>) => void;
  onRoom: (listener: (room: RoomView) => void) => void;
}

async function screen(roomId: string, role: 'host' | 'player' | 'watcher', name: string) {
  const socket = new WebSocket(`${base.replace(/^http/, 'ws')}${SOCKET_PATH}`);
  const listeners: Array<(room: RoomView) => void> = [];
  const self: Screen = {
    socket,
    seat: null,
    room: null,
    roundTrips: [],
    send: (message) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
    },
    onRoom: (listener) => listeners.push(listener),
  };
  socket.on('message', (raw) => {
    const message = parseServerMessage(String(raw));
    if (!message) return;
    if (message.t === 'pong') self.roundTrips.push(Date.now() - message.echo);
    if (message.t === 'joined') self.seat = message.seat ?? null;
    if (message.t === 'joined' || message.t === 'room') {
      self.room = message.room;
      for (const listener of listeners) listener(message.room);
    }
  });
  await new Promise((resolve, reject) => {
    socket.once('open', resolve);
    socket.once('error', reject);
  });
  self.send({ t: 'join', roomId, role, name, pic: null });
  const pinging = setInterval(() => self.send({ t: 'ping', at: Date.now() }), PING_EVERY_MS);
  socket.on('close', () => clearInterval(pinging));
  return self;
}

// The host's part

const buzzSettled: number[] = [];
let questionsPlayed = 0;

function firstOpenCell(room: RoomView): { themeIndex: number; questionIndex: number } | null {
  const round = room.game?.rounds[room.game.roundIndex];
  for (const [themeIndex, theme] of (round?.themes ?? []).entries()) {
    for (const [questionIndex, question] of theme.questions.entries()) {
      if (!question.played) return { themeIndex, questionIndex };
    }
  }
  return null;
}

/** What the host does about an open question, once per state. */
function hostOnQuestion(host: Screen, open: OpenQuestion, seats: number[]): void {
  if (open.reveal) {
    host.send({ t: 'continue' });
    return;
  }
  if (open.announcing) {
    host.send({ t: 'show_question' });
    return;
  }
  if (open.secretPrice && open.race?.winnerSeat == null) {
    const other = seats.find((seat) => seat !== host.room?.game?.pickerSeat) ?? seats[0];
    host.send({ t: 'choose_answerer', seat: other });
    return;
  }
  if (open.secretPrice?.chosen === null) {
    host.send({ t: 'choose_price', amount: open.secretPrice.maximum });
    return;
  }
  if (open.stake && open.race?.winnerSeat == null) {
    if (open.stake.highBid == null) host.send({ t: 'bid', amount: open.stake.minimum ?? 0 });
    else host.send({ t: 'pass_bid' });
    return;
  }
  if (open.allAnswer) {
    for (const seat of open.allAnswer.pending) {
      if (open.answers[seat] !== undefined && !open.allAnswer.marks?.[seat]) {
        host.send({ t: 'judge_seat', seat, outcome: Math.random() < 0.5 ? 'right' : 'wrong' });
      }
    }
    return;
  }
  for (let press = 0; press < 4; press += 1) host.send({ t: 'next_step' });
  if (open.race === null) {
    host.send({ t: 'arm_buzzers' });
    return;
  }
  if (open.race.winnerSeat != null) {
    host.send({ t: 'judge', outcome: Math.random() < 0.7 ? 'right' : 'wrong' });
  }
}

function hostReacts(host: Screen, room: RoomView): void {
  const game = room.game;
  if (!game) return;
  const seats = room.seats.map((seat) => seat.seat);
  if (game.show) {
    if (game.show.step === 'chooseFirst') {
      host.send({ t: 'choose_first', seat: game.show.candidates[0] ?? 1 });
    } else host.send({ t: 'advance_show' });
    return;
  }
  if (game.final) {
    host.send({ t: 'choose_striker', seat: game.final.strikers[0] ?? game.final.seats[0] });
    return;
  }
  if (game.open) {
    hostOnQuestion(host, game.open, seats);
    return;
  }
  const cell = firstOpenCell(room);
  if (cell) {
    questionsPlayed += 1;
    host.send({ t: 'pick', ...cell });
  }
}

// A player's part

/** A finalist whose turn it is strikes the first theme still standing (D-73). */
function playerStrikes(player: Screen, room: RoomView): void {
  const game = room.game;
  const final = game?.final;
  if (!game || !final || game.open || player.seat === null) return;
  if (!final.strikers.includes(player.seat)) return;
  // A struck theme's question counts as played.
  const themes = game.rounds[game.roundIndex]?.themes ?? [];
  const standing = themes.findIndex((theme) =>
    theme.questions.some((question) => !question.played),
  );
  if (standing >= 0) player.send({ t: 'strike_theme', themeIndex: standing });
}

function playerReacts(
  player: Screen,
  room: RoomView,
  table: { buzzed: Set<string>; settling: Array<(room: RoomView) => boolean> },
): void {
  playerStrikes(player, room);
  const open = room.game?.open;
  const seat = player.seat;
  if (!open || seat === null || open.reveal) return;
  const key = `${room.game?.roundIndex}-${open.themeIndex}-${open.questionIndex}`;

  if (open.stakeAll?.pending.includes(seat)) player.send({ t: 'set_stake', amount: 100 });
  if (open.allAnswer?.pending.includes(seat) && open.answers[seat] === undefined) {
    player.send({ t: 'submit_answer', text: 'Відповідь' });
  }
  const race = open.race;
  const raceKey = `${key}-${race?.openedAt}`;
  if (
    race &&
    race.winnerSeat == null &&
    !table.buzzed.has(raceKey) &&
    !open.lockedOut.includes(seat)
  ) {
    table.buzzed.add(raceKey);
    const armedSeen = Date.now();
    setTimeout(() => {
      player.send({ t: 'buzz', at: race.openedAt + (Date.now() - armedSeen) });
      const sentAt = Date.now();
      const waiting = (next: RoomView) => {
        const winner = next.game?.open?.race?.winnerSeat;
        if (winner != null && buzzSettled.length < 10_000) buzzSettled.push(Date.now() - sentAt);
        return winner != null;
      };
      table.settling.push(waiting);
    }, between(BUZZ_DELAY_MS));
  }
}

// The game

function report(startedAt: number, everyone: Screen[]): void {
  const roundTrips = everyone.flatMap((one) => one.roundTrips);
  say(
    `after ${Math.round((Date.now() - startedAt) / 1000)} s: ${questionsPlayed} questions picked`,
  );
  say(
    `  round trips: p50 ${percentile(roundTrips, 0.5)} ms, p95 ${percentile(roundTrips, 0.95)} ms, max ${percentile(roundTrips, 1)} ms (${roundTrips.length})`,
  );
  say(
    `  buzz settled: p50 ${percentile(buzzSettled, 0.5)} ms, p95 ${percentile(buzzSettled, 0.95)} ms (${buzzSettled.length})`,
  );
  say(
    `  media: ${media.files} files, ${(media.bytes / 1024 / 1024).toFixed(1)} MB, ${media.failed} failed, p95 ${percentile(media.ms, 0.95)} ms`,
  );
}

/** One room and its table, played to its end. Hands back its screens, for the report. */
async function playGame(packId: string, pack: Pack, everyone: Screen[]): Promise<void> {
  const room = await openRoom(packId);
  say(`room ${room.pin}: ${PLAYERS} players, ${WATCHERS} watchers`);

  const host = await screen(room.roomId, 'host', 'Ведучий');
  const players: Screen[] = [];
  for (let index = 1; index <= PLAYERS; index += 1) {
    players.push(await screen(room.roomId, 'player', `Бот ${index}`));
  }
  const watchers: Screen[] = [];
  for (let index = 1; index <= WATCHERS; index += 1) {
    watchers.push(await screen(room.roomId, 'watcher', `Екран ${index}`));
  }
  const table = [host, ...players, ...watchers];
  everyone.push(...table);

  const reactions = {
    buzzed: new Set<string>(),
    settling: [] as Array<(room: RoomView) => boolean>,
  };
  const preloaded = new Set<number>();
  let lastChange = Date.now();
  let lastState = '';
  for (const player of players) player.onRoom((view) => playerReacts(player, view, reactions));
  players[0]?.onRoom((view) => {
    reactions.settling = reactions.settling.filter((waiting) => !waiting(view));
  });
  host.onRoom((view) => {
    const roundIndex = view.game?.roundIndex;
    if (roundIndex !== undefined && !preloaded.has(roundIndex)) {
      preloaded.add(roundIndex);
      const entries = roundEntries(pack, roundIndex);
      say(`${room.pin} round ${roundIndex + 1}: every screen loads ${entries.length} files`);
      for (let screenIndex = 0; screenIndex < table.length; screenIndex += 1) {
        void preload(packId, entries);
      }
    }
    const state = JSON.stringify([
      view.game?.show,
      view.game?.open?.reveal,
      view.game?.open?.race,
      view.game?.open?.announcing,
      view.game?.open?.step,
      view.game?.open?.allAnswer,
      view.game?.open?.stakeAll,
      view.game?.final,
      view.game?.open?.themeIndex,
      view.game?.open?.questionIndex,
    ]);
    if (state !== lastState) {
      lastState = state;
      lastChange = Date.now();
    }
    // A beat between moves, as a person takes, and so a broadcast's echo isn't answered twice.
    setTimeout(() => hostReacts(host, view), 120);
  });

  host.send({ t: 'start' });
  const startedAt = Date.now();
  await new Promise<void>((resolve) => {
    const watch = setInterval(() => {
      const view = host.room;
      if (view?.phase === 'ended' || Date.now() - startedAt > GAME_LIMIT_MS) {
        clearInterval(watch);
        resolve();
        return;
      }
      if (Date.now() - lastChange > STUCK_MS && view?.game?.open) {
        // A state the bots don't know how to move: the host gives the question up.
        host.send({ t: 'give_up' });
        host.send({ t: 'continue' });
        lastChange = Date.now();
      } else if (Date.now() - lastChange > STUCK_MS && view) {
        hostReacts(host, view);
        for (const player of players) playerStrikes(player, view);
        lastChange = Date.now();
      }
    }, 1_000);
  });
  say(
    `${room.pin} over: ${host.room?.phase} after ${Math.round((Date.now() - startedAt) / 1000)} s`,
  );
}

async function main(): Promise<void> {
  if (!base || !packFile) {
    throw new Error('usage: loadGame.ts <server url> <pack.siq> [players] [watchers] [games]');
  }
  say(`uploading ${basename(packFile)}`);
  const { packId } = await uploadPack();
  const pack = (await (await fetch(`${base}${PACKS_PATH}/${packId}`)).json()) as Pack;

  const everyone: Screen[] = [];
  const startedAt = Date.now();
  const reporting = setInterval(() => report(startedAt, everyone), REPORT_EVERY_MS);
  await Promise.all(Array.from({ length: GAMES }, () => playGame(packId, pack, everyone)));
  clearInterval(reporting);
  report(startedAt, everyone);
  for (const one of everyone) one.socket.close();
}

main().catch((error: unknown) => {
  say(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
