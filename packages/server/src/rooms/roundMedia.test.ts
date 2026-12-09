import { type RoundMedia, roundMediaPath } from '@svoyak/protocol';
import { parsePackage, roundMediaEntries } from '@svoyak/siq';
import { SAMPLE_PACK_XML } from '@svoyak/siq/testing';
import { describe, expect, it } from 'vitest';
import { base, createRoom, useLiveServer } from './live/harness.ts';
import { shuffled } from './roundMedia.ts';

useLiveServer();

describe('GET a round’s media', () => {
  it('lists the files the round shows, its answers’ included, and nothing else', async () => {
    const room = await createRoom();
    const expected = roundMediaEntries(parsePackage(SAMPLE_PACK_XML), 0);

    const response = await fetch(`${base}${roundMediaPath(room.roomId, 0)}`);
    const body = (await response.json()) as RoundMedia;

    expect(response.status).toBe(200);
    expect(Object.keys(body)).toEqual(['entries']);
    expect([...body.entries].sort()).toEqual([...expected].sort());
  });

  it('says plainly when the game is gone', async () => {
    const response = await fetch(`${base}${roundMediaPath('0'.repeat(8).padEnd(36, '-'), 0)}`);

    expect(response.status).toBe(404);
  });
});

describe('shuffled', () => {
  it('keeps every item, and leaves the list it was given as it was', () => {
    const items = ['a', 'b', 'c', 'd'];

    const result = shuffled(items);

    expect([...result].sort()).toEqual(items);
    expect(items).toEqual(['a', 'b', 'c', 'd']);
  });
});
