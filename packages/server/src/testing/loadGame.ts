// One whole game against a running server, played by bots, to see how the server holds it:
//   pnpm --filter @svoyak/server exec tsx src/testing/loadGame.ts <server url> <pack.siq> [players] [watchers] [games] [media|no-media]
// The host reacts to every state the way a person would — picks, moves on, opens the
// buzzers, judges — the players buzz, stake and answer, and every screen downloads each
// round's media as the app does (D-133). It reports round trips, how long buzzes take to be
// settled, and what the media cost. Not a test the suite runs: a tool for a hosted server.
import { basename } from 'node:path';
import { PACK_KEY_HEADER, PACKS_PATH } from '@svoyak/protocol';
import { type Pack, roundMediaEntries } from '@svoyak/siq';
import { hostReacts } from './load/host.ts';
import { playerReacts, playerStrikes } from './load/player.ts';
import { report, say } from './load/report.ts';
import { type RoomView, type Screen, screen } from './load/screen.ts';
import { openRoom, preload, uploadPack } from './load/serverCalls.ts';
import {
  base,
  GAME_LIMIT_MS,
  GAMES,
  LOADS_MEDIA,
  PLAYERS,
  packFile,
  REPORT_EVERY_MS,
  STUCK_MS,
  WATCHERS,
} from './load/settings.ts';

/** One room and its table, played to its end. Its screens join `everyone`, for the report;
 *  hands back whether the game reached its end. */
async function playGame(packId: string, pack: Pack, everyone: Screen[]): Promise<boolean> {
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
    if (LOADS_MEDIA && roundIndex !== undefined && !preloaded.has(roundIndex)) {
      preloaded.add(roundIndex);
      const entries = roundMediaEntries(pack, roundIndex);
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
  return host.room?.phase === 'ended';
}

async function main(): Promise<void> {
  if (!base || !packFile) {
    throw new Error(
      'usage: loadGame.ts <server url> <pack.siq> [players] [watchers] [games] [media|no-media]',
    );
  }
  say(`uploading ${basename(packFile)}`);
  const { packId, packKey } = await uploadPack();
  const opened = await fetch(`${base}${PACKS_PATH}/${packId}`, {
    headers: { [PACK_KEY_HEADER]: packKey },
  });
  const pack = (await opened.json()) as Pack;

  const everyone: Screen[] = [];
  const startedAt = Date.now();
  const reporting = setInterval(() => report(startedAt, everyone), REPORT_EVERY_MS);
  const ended = await Promise.all(
    Array.from({ length: GAMES }, () => playGame(packId, pack, everyone)),
  );
  clearInterval(reporting);
  report(startedAt, everyone);
  for (const one of everyone) one.socket.close();
  // A game that never reached its end fails the run: the daily check on the hosted server
  // reads this as its answer.
  if (ended.includes(false)) {
    say(`${ended.filter((done) => !done).length} of ${ended.length} games did not end`);
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  say(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
