import { randomInt } from 'node:crypto';
import type { ServerResponse } from 'node:http';
import type { RoundMedia } from '@svoyak/protocol';
import { roundMediaEntries } from '@svoyak/siq';
import { PACK_GONE, readPack } from '../packs/serve.ts';
import { fail, sendJson } from '../reply.ts';
import type { RoomRecord } from './room.ts';

/** A list in an order of its own, so where a file stands says nothing about its question. */
export function shuffled<Item>(items: readonly Item[]): Item[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = randomInt(index + 1);
    [result[index], result[other]] = [result[other] as Item, result[index] as Item];
  }
  return result;
}

/** A round's files still to be shown, for every screen in the room to load ahead (SIGame's
 *  `ROUNDCONTENT`): the questions already played left out, the rest shuffled — so the table
 *  can have every question's pictures and clips ready without ever being given the pack, its
 *  questions' words or its answers. An answer's own media is not listed: it loads at the
 *  reveal (D-214). */
export async function roundMediaRoute(
  res: ServerResponse,
  room: RoomRecord,
  roundIndex: number,
): Promise<void> {
  try {
    const pack = await readPack(room.packId);
    const board = room.game?.rounds[roundIndex];
    const played = (themeIndex: number, questionIndex: number) =>
      board?.themes[themeIndex]?.questions[questionIndex]?.played ?? false;
    const body: RoundMedia = { entries: shuffled(roundMediaEntries(pack, roundIndex, played)) };
    sendJson(res, 200, body);
  } catch {
    fail(res, 404, PACK_GONE);
  }
}
